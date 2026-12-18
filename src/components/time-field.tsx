import { Field } from './ui';

// On phones this is a plain HH:MM box for now; the web version uses the browser's time picker.
export function TimeField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <Field value={value} onChangeText={onChange} placeholder="HH:MM" accessibilityLabel={label} style={{ minWidth: 90 }} />;
}
