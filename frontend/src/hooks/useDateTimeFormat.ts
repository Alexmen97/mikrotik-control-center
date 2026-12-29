import { useMemo } from 'react';
import { useTimeFormatPreferences } from './useTimeFormatPreferences';
import { createDateTimeFormat } from '../utils/dateTimeFormat';
import { locale } from '../i18n';

/** Subscribe each view so changing the preference updates its timestamps. */
export function useDateTimeFormat() {
  const { effectiveTimeFormat: timeFormat } = useTimeFormatPreferences();
  const formatters = useMemo(() => createDateTimeFormat(timeFormat, locale), [timeFormat]);
  return { ...formatters, timeFormat };
}
