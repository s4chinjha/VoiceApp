import React from 'react';
import {SelectField} from './SelectField';

export type LanguageOption = {
  tag: string;
  displayName: string;
  badges?: string[];
};

type Props = {
  label?: string;
  value: string;
  options: LanguageOption[];
  onChange: (tag: string) => void;
  loading?: boolean;
  onRefresh?: () => void;
  disabled?: boolean;
  note?: string;
  emptyMessage?: string;
  sheetTitle?: string;
};

export function LanguageSelector({
  label = 'Language',
  value,
  options,
  onChange,
  loading,
  onRefresh,
  disabled,
  note,
  emptyMessage,
  sheetTitle = 'Choose language',
}: Props) {
  return (
    <SelectField
      label={label}
      value={value}
      options={options.map(option => ({
        value: option.tag,
        label: option.displayName,
        sublabel: option.tag,
        badges: option.badges,
      }))}
      onChange={onChange}
      loading={loading}
      onRefresh={onRefresh}
      disabled={disabled}
      note={note}
      placeholder="Select a language"
      sheetTitle={sheetTitle}
      emptyMessage={emptyMessage}
    />
  );
}
