import React from 'react';
import { View } from 'react-native';

import { colors } from '@/theme/tokens';

import { Checkbox, Chip, Input, T } from './ui';

export type Field = {
  code: string;
  label: string;
  type: 'int' | 'decimal' | 'bool' | 'enum' | 'multienum' | 'text' | 'date';
  unit: string;
  required: boolean;
  options: { code: string; label: string }[];
  validation: { min?: number; max?: number; regex?: string };
};

/** Форма по JSON-схеме категории (ТЗ 8.3): новые параметры добавляются в админке без релиза. */
export function DynamicFields({ fields, values, onChange, errors = {} }: {
  fields: Field[]; values: Record<string, any>; onChange: (code: string, v: any) => void; errors?: Record<string, string[] | string>;
}) {
  return (
    <View>
      {fields.map((f) => {
        const err = errors[f.code];
        const errText = Array.isArray(err) ? err[0] : err;
        const label = `${f.label}${f.unit ? `, ${f.unit}` : ''}${f.required ? ' *' : ''}`;
        if (f.type === 'bool') {
          return <Checkbox key={f.code} checked={!!values[f.code]} onChange={(v) => onChange(f.code, v)} label={f.label} />;
        }
        if (f.type === 'enum' || f.type === 'multienum') {
          const multi = f.type === 'multienum';
          const cur = values[f.code];
          return (
            <View key={f.code} style={{ marginBottom: 16 }}>
              <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>{label}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {f.options.map((o) => {
                  const sel = multi ? (cur || []).includes(o.code) : cur === o.code;
                  return (
                    <Chip key={o.code} label={o.label} selected={sel} onPress={() => {
                      if (multi) onChange(f.code, sel ? (cur || []).filter((x: string) => x !== o.code) : [...(cur || []), o.code]);
                      else onChange(f.code, sel ? undefined : o.code);
                    }} />
                  );
                })}
              </View>
              {errText ? <T v="caption" color={colors.danger} style={{ marginTop: 4 }}>{errText}</T> : null}
            </View>
          );
        }
        const numeric = f.type === 'int' || f.type === 'decimal';
        return (
          <Input
            key={f.code}
            label={label}
            value={values[f.code] !== undefined && values[f.code] !== null ? String(values[f.code]) : ''}
            keyboardType={numeric ? (f.type === 'decimal' ? 'decimal-pad' : 'number-pad') : 'default'}
            onChangeText={(t) => {
              if (!numeric) return onChange(f.code, t);
              const clean = t.replace(',', '.').replace(f.type === 'int' ? /[^\d-]/g : /[^\d.]/g, '');
              onChange(f.code, clean === '' ? undefined : f.type === 'int' ? parseInt(clean, 10) : clean.endsWith('.') ? clean : Number(clean));
            }}
            error={errText}
          />
        );
      })}
    </View>
  );
}

export function validateFields(fields: Field[], values: Record<string, any>) {
  const errors: Record<string, string> = {};
  fields.forEach((f) => {
    const v = values[f.code];
    if (f.required && (v === undefined || v === '' || v === null)) errors[f.code] = 'Обязательное поле';
    else if (v !== undefined && (f.type === 'int' || f.type === 'decimal')) {
      if (f.validation?.min !== undefined && Number(v) < f.validation.min) errors[f.code] = `Не меньше ${f.validation.min}`;
      if (f.validation?.max !== undefined && Number(v) > f.validation.max) errors[f.code] = `Не больше ${f.validation.max}`;
    }
  });
  if (values.floor && values.floors_total && Number(values.floor) > Number(values.floors_total)) errors.floor = 'Этаж больше этажности дома';
  return errors;
}
