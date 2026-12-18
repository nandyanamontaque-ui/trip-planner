import { Field } from './ui';

// On phones this is a plain YYYY-MM-DD box for now; the web version uses the browser's date picker.
export function DateField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string; dark?: boolean }) {
  return <Field value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" accessibilityLabel={label} style={{ minWidth: 150 }} />;
}
