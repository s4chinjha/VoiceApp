import React from 'react';
import type {TtsVoice} from 'react-native-native-text-to-speech';
import {SelectField} from './SelectField';

type Props = {
  voices: TtsVoice[];
  value: string;
  onChange: (voiceName: string) => void;
  onPreview: (voiceName: string) => void;
  previewingVoice?: string | null;
  loading?: boolean;
  onRefresh?: () => void;
  disabled?: boolean;
  note?: string;
};

function qualityLabel(quality: string): string {
  return `Quality: ${quality.replace('_', ' ')}`;
}

export function VoiceSelector({
  voices,
  value,
  onChange,
  onPreview,
  previewingVoice,
  loading,
  onRefresh,
  disabled,
  note,
}: Props) {
  return (
    <SelectField
      label="Voice"
      value={value}
      options={voices.map(voice => {
        const badges: string[] = [qualityLabel(voice.quality)];
        if (voice.isDefault) {
          badges.push('Default');
        }
        if (voice.networkRequired) {
          badges.push('Network');
        }
        if (voice.notInstalled) {
          badges.push('Not installed');
        }
        return {
          value: voice.name,
          label: voice.displayName,
          sublabel: voice.name,
          badges,
        };
      })}
      onChange={onChange}
      loading={loading}
      onRefresh={onRefresh}
      disabled={disabled}
      note={
        note ??
        'Voice metadata comes from the installed engine. Android does not report voice gender, so it is not shown.'
      }
      placeholder="Select a voice"
      sheetTitle="Choose voice"
      emptyMessage="The installed engine reported no voices for this language."
      trailingAction={{
        label: '▶ Preview',
        onPress: onPreview,
        activeValue: previewingVoice ?? null,
      }}
    />
  );
}
