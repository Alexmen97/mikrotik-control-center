"""Verify rcodesign ad-hoc signatures for a universal .NET macOS app.

Usage: python verify_macos.py "path to.app"
Checks signed pages and special slots against the packaged bytes. This check is
for this build's signature format, not a macOS trust or notarization assessment.
See Apple TN3126 and osfmk/kern/cs_blobs.h.
"""
import json
import plistlib
from hashlib import sha256
from pathlib import Path
from struct import unpack_from as unpack


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify_slice(data, identifier, info, resources):
    commands, command_bytes = unpack('<II', data, 16)
    position = 32
    signature = None
    for _ in range(commands):
        cmd, size = unpack('<II', data, position)
        require(size >= 8 and position + size <= len(data), 'Invalid Mach-O load command')
        if cmd == 0x1d:  # LC_CODE_SIGNATURE
            require(signature is None and size == 16, 'Malformed LC_CODE_SIGNATURE')
            signature = unpack('<II', data, position + 8)
        position += size
    require(position == 32 + command_bytes and signature, 'Missing code signature or bad load commands')
    offset, length = signature
    require(position <= offset and offset + length == len(data), 'Signature not at end of slice')

    magic, total, count = unpack('>3I', data, offset)
    require(magic == 0xfade0cc0 and 12 + count*8 <= total <= length, 'Invalid signature superblob')
    blobs = {}
    headers = {0: 0xfade0c02, 2: 0xfade0c01, 5: 0xfade7171, 7: 0xfade7172, 0x10000: 0xfade0b01}
    for i in range(count):
        slot, start = unpack('>II', data, offset + 12 + i*8)
        require(slot in headers and slot not in blobs and 12 + count*8 <= start <= total-8,
                f'Invalid signature slot {slot}')
        magic, size = unpack('>II', data, offset + start)
        require(magic == headers[slot] and 8 <= size <= total-start, f'Invalid signing blob {slot}')
        blobs[slot] = data[offset+start:offset+start+size]
    require(blobs.keys() == headers.keys() and len(blobs[0x10000]) == 8,
            'Expected ad-hoc signature with an empty CMS wrapper')
    key = 'com.apple.security.cs.allow-jit'
    entitlements = plistlib.loads(blobs[5][8:])
    require(set(entitlements) == {key} and entitlements[key] is True, 'Unexpected XML entitlements')
    # Exact DER for the single boolean allow-jit entitlement emitted by rcodesign 0.29.
    expected_der = bytes.fromhex('702b020101b02630240c1f') + key.encode() + bytes.fromhex('0101ff')
    require(blobs[7][8:] == expected_der, 'Unexpected DER entitlements')

    cd = blobs[0]
    _, _, version, flags, hashes, ident, special, pages, limit, width, algorithm, _, exp = unpack('>9I4B', cd)
    require(version == 0x20400 and flags == 2 and width == 32 and algorithm == 2,
            'Expected ad-hoc SHA-256 CodeDirectory')
    require(exp in (12, 14) and limit == offset, 'Wrong page size or code limit')
    page_size = 1 << exp
    require(pages == (limit+page_size-1)//page_size and special == 7, 'Wrong code or special slot count')
    require(88 <= ident < hashes - special*width and len(cd) == hashes + pages*width,
            'Invalid CodeDirectory offsets')
    require(cd[ident:hashes-special*width] == identifier.encode() + bytes(1),
            'Bundle identifier differs from Info.plist')
    for i, start in enumerate(range(0, limit, page_size)):
        digest = sha256(data[start:min(start+page_size, limit)]).digest()
        pos = hashes + i*width
        require(cd[pos:pos+width] == digest, f'Bad digest at page {i}')
    for slot, raw in enumerate([info, blobs[2], resources, None, blobs[5], None, blobs[7]], 1):
        pos = hashes - slot*width
        digest = sha256(raw).digest() if raw is not None else bytes(width)
        require(cd[pos:pos+width] == digest, f'Bad digest in special slot {slot}')
    return {'pages': pages, 'special_slots': special, 'cdhash': sha256(cd).hexdigest()[:40]}


def verify_bundle(app):
    contents = Path(app) / 'Contents'
    info = (contents / 'Info.plist').read_bytes()
    metadata = plistlib.loads(info)
    executable = metadata['CFBundleExecutable']
    require(Path(executable).name == executable, 'Invalid executable name')
    resources = (contents / '_CodeSignature/CodeResources').read_bytes()
    fat = (contents / 'MacOS' / executable).read_bytes()
    require(unpack('>II', fat) == (0xcafebabe, 2), 'Expected two Mach-O architectures')
    architectures = {0x1000007: 'x86_64', 0x100000c: 'arm64'}
    report = {}
    ranges = []
    for i in range(2):
        cpu, sub, base, size, align = unpack('>5I', fat, 8 + 20*i)
        require(cpu in architectures and 0 <= align <= 30 and base % (1 << align) == 0,
                'Invalid or duplicate architecture or misaligned slice')
        arch = architectures.pop(cpu)
        require(48 <= base < base + size <= len(fat), 'Invalid slice range')
        require(all(base >= b or base + size <= a for a, b in ranges), 'Overlapping slices')
        ranges.append((base, base + size))
        data = memoryview(fat)[base:base+size]
        require(unpack('<4I', data) == (0xfeedfacf, cpu, sub, 2), f'Bad {arch} Mach-O header')
        try:
            report[arch] = verify_slice(data, metadata['CFBundleIdentifier'], info, resources)
        except ValueError as exc:
            raise ValueError(f'{arch}: {exc}') from exc
    return report


if __name__ == '__main__':
    import sys
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print(json.dumps(verify_bundle(sys.argv[1]), indent=2))
