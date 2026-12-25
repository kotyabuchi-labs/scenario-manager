import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';
import { matchesStyleContextSource } from './surfaceAdapters';

import { readFileSync } from 'node:fs';

const SAVE = 'action:src/app/actions.ts#save';

// src/lib/create-style-context.tsx のprops分離と転送の形を再現する。
const styleContext = `
  'use client';
  import {
    createContext, type ElementType, type ForwardRefExoticComponent,
    forwardRef, type PropsWithoutRef, type RefAttributes, useContext,
  } from 'react';
  type SlotRecipeFn = {
    (props?: Record<string, unknown>): Record<string, string>;
    variantKeys: readonly string[];
  };
  type StyleContextValue = Record<string, string>;
  const StyleContext = createContext<StyleContextValue | null>(null);
  export const createStyleContext = <T extends SlotRecipeFn>(recipe: T) => {
    const variantKeys = new Set<string>(recipe.variantKeys);
    const useStyleContext = () => {
      const context = useContext(StyleContext);
      if (!context) {
        throw new Error('useStyleContext must be used within a StyleContext.Provider');
      }
      return context;
    };
    const withProvider = <TRef, TProps extends { className?: string }>(
      Component: ElementType, slot: string,
    ): ForwardRefExoticComponent<PropsWithoutRef<TProps> & RefAttributes<TRef>> => {
      const StyledComponent = forwardRef<TRef, TProps>((props, ref) => {
        const { className, ...rest } = props;
        const entries = Object.entries(rest);
        const variantProps = Object.fromEntries(
          entries.filter(([key]) => variantKeys.has(key)),
        );
        const elementProps = Object.fromEntries(
          entries.filter(([key]) => !variantKeys.has(key)),
        );
        const styles = recipe(variantProps);
        const slotClassName = styles[slot];
        return (
          <StyleContext.Provider value={styles}>
            <Component
              ref={ref}
              className={className ? \`\${slotClassName} \${className}\` : slotClassName}
              {...elementProps}
            />
          </StyleContext.Provider>
        );
      });
      StyledComponent.displayName = \`Styled\${(Component as { displayName?: string; name?: string }).displayName || (Component as { name?: string }).name || 'Component'}\`;
      return StyledComponent as ForwardRefExoticComponent<PropsWithoutRef<TProps> & RefAttributes<TRef>>;
    };
    const withContext = <TRef, TProps extends { className?: string }>(
      Component: ElementType, slot: string,
    ): ForwardRefExoticComponent<PropsWithoutRef<TProps> & RefAttributes<TRef>> => {
      const StyledComponent = forwardRef<TRef, TProps>((props, ref) => {
        const { className, ...rest } = props;
        const styles = useStyleContext();
        const slotClassName = styles[slot];
        return (
          <Component
            ref={ref}
            className={className ? \`\${slotClassName} \${className}\` : slotClassName}
            {...rest}
          />
        );
      });
      StyledComponent.displayName = \`Styled\${(Component as { displayName?: string; name?: string }).displayName || (Component as { name?: string }).name || 'Component'}\`;
      return StyledComponent as ForwardRefExoticComponent<PropsWithoutRef<TProps> & RefAttributes<TRef>>;
    };
    return { withProvider, withContext };
  };
`;

// src/components/elements/select/select.tsx と同じ部位の分割代入・型引数・props転送。
const selectComponent = `
  import { Select as ArkSelect, type SelectRootProps } from '@ark-ui/react/select';
  import { type ComponentPropsWithoutRef } from 'react';
  import { createStyleContext } from '@/lib/create-style-context';
  import { type SelectVariantProps, select } from '@/styled-system/recipes';
  const { withProvider, withContext } = createStyleContext(select);
  type SelectItem = { label: string; value: string };
  const Root = withProvider<HTMLDivElement, SelectRootProps<SelectItem> & SelectVariantProps>(ArkSelect.Root, 'root');
  const Trigger = withContext<HTMLButtonElement, ComponentPropsWithoutRef<typeof ArkSelect.Trigger>>(ArkSelect.Trigger, 'trigger');
  const ValueText = withContext<HTMLSpanElement, ComponentPropsWithoutRef<typeof ArkSelect.ValueText>>(ArkSelect.ValueText, 'valueText');
  export const Select = ({ onValueChange, ...rest }) => (
    <Root onValueChange={onValueChange} {...rest}>
      <ArkSelect.HiddenSelect />
      <ArkSelect.Control>
        <Trigger><ValueText /></Trigger>
      </ArkSelect.Control>
    </Root>
  );
  export const SelectWithTrigger = ({ onClick }) => (
    <Root><Trigger onClick={onClick} /></Root>
  );
`;

const inspect = (page: string, extra: Record<string, string> = {}) =>
  buildInventory(
    createSourceFixture({
      'lib.d.ts': 'interface Array<T> { [index: number]: T }',
      'src/app/actions.ts': "'use server'; export async function save() {}",
      'src/app/page.tsx': `
        import { save } from './actions';
        ${page}
      `,
      'src/lib/create-style-context.tsx': styleContext,
      'src/components/elements/select/select.tsx': selectComponent,
      'src/styled-system/recipes.ts':
        "export { select, type SelectVariantProps } from '../../styled-system/recipes/select';",
      'styled-system/recipes/select.d.ts': `
        interface SelectVariant { size: string; variant: string; focusStyle: string }
        export type SelectVariantProps = SelectVariant;
        interface SelectRecipe {
          (props?: SelectVariantProps): Record<string, string>;
          variantKeys: Array<keyof SelectVariant>;
        }
        export declare const select: SelectRecipe;
      `,
      'node_modules/react/index.d.ts': `
        export declare function createContext<T>(value: T): unknown;
        export declare function forwardRef<TRef, TProps>(render: (props: TProps, ref: TRef) => unknown): unknown;
        export declare function useContext<T>(context: T): T;
        export type ComponentPropsWithoutRef<T> = T;
      `,
      'node_modules/@ark-ui/react/select.d.ts': `
        export type SelectRootProps<T> = { onValueChange?: () => void };
        export declare const Select: {
          Root: unknown; Trigger: unknown; ValueText: unknown; HiddenSelect: unknown;
          Control: unknown; Positioner: unknown; Content: unknown; Item: unknown; ItemText: unknown;
        };
      `,
      'node_modules/@ark-ui/react/toggle-group.d.ts':
        'export declare const ToggleGroup: { Root: unknown; Item: unknown };',
      'node_modules/@ark-ui/react/radio-group.d.ts':
        'export declare const RadioGroup: { Root: unknown; Item: unknown; ItemControl: unknown; ItemText: unknown; ItemHiddenInput: unknown };',
      'node_modules/@ark-ui/react/rating-group.d.ts':
        'export declare const RatingGroup: { Root: unknown; Label: unknown; Control: unknown; Item: unknown };',
      'node_modules/@ark-ui/react/number-input.d.ts':
        'export declare const NumberInput: { Root: unknown; Input: unknown; Control: unknown; IncrementTrigger: unknown; DecrementTrigger: unknown };',
      'node_modules/@ark-ui/react/factory.d.ts':
        'export declare const ark: { div: unknown };',
      ...extra,
    }),
  ).surfaceAnalysis;

const interactions = (result: ReturnType<typeof inspect>) =>
  result.bindings.map(({ siteId, branches }) => {
    const site = result.sites.find(({ id }) => id === siteId);
    return {
      tag: site?.tag,
      event: site?.kind === 'interaction' ? site.event : undefined,
      resolution: branches[0]?.resolution,
    };
  });

const resolved = (tag: string, event: string) => ({
  tag,
  event,
  resolution: { kind: 'resolved', targetIds: [SAVE] },
});

describe('Arkの部位とcreateStyleContext', () => {
  it('実際のcreateStyleContextと認定用の写しの実行時の構文が一致する', () => {
    const source = ts.createSourceFile(
      'src/lib/create-style-context.tsx',
      readFileSync(
        new URL('../../../src/lib/create-style-context.tsx', import.meta.url),
        'utf8',
      ).replace(/\r\n?/g, '\n'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    expect(
      matchesStyleContextSource(source),
      'src/lib/create-style-context.tsx を直したら、scripts/e2e/extractors/surfaceAdapters.ts の styleContextSource も同じ形に直してください。',
    ).toBe(true);
  });

  it('写しと単項演算子だけが違う実装を認定しない', () => {
    const source = ts.createSourceFile(
      'src/lib/create-style-context.tsx',
      readFileSync(
        new URL('../../../src/lib/create-style-context.tsx', import.meta.url),
        'utf8',
      )
        .replace(/\r\n?/g, '\n')
        .replace('if (!context)', 'if (~context)'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    expect(matchesStyleContextSource(source)).toBe(false);
  });

  it('SelectのRootとTriggerを包んでもArkのsiteとして操作を追う', () => {
    const result = inspect(`
      import { Select, SelectWithTrigger } from '@/components/elements/select/select';
      export default function Page() {
        return <>
          <Select onValueChange={save} variant="form" />
          <SelectWithTrigger onClick={save} />
        </>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(interactions(result)).toHaveLength(2);
    expect(interactions(result)).toEqual(
      expect.arrayContaining([
        resolved('package:@ark-ui/react/select#Select.Root', 'select'),
        resolved('package:@ark-ui/react/select#Select.Trigger', 'click'),
      ]),
    );
  });

  it('Rootのコールバックと各部位の操作を追う', () => {
    const result = inspect(`
      import { ToggleGroup } from '@ark-ui/react/toggle-group';
      import { RadioGroup } from '@ark-ui/react/radio-group';
      import { RatingGroup } from '@ark-ui/react/rating-group';
      import { NumberInput } from '@ark-ui/react/number-input';
      import { Select } from '@ark-ui/react/select';
      import { ark } from '@ark-ui/react/factory';
      export default function Page() {
        return <ark.div onClick={save}>
          <ToggleGroup.Root onValueChange={save}>
            <ToggleGroup.Item onClick={save} />
          </ToggleGroup.Root>
          <RadioGroup.Root onValueChange={save}>
            <RadioGroup.Item onClick={save} onClickCapture={save}>
              <RadioGroup.ItemControl />
              <RadioGroup.ItemText>選択肢</RadioGroup.ItemText>
              <RadioGroup.ItemHiddenInput onChange={save} />
            </RadioGroup.Item>
          </RadioGroup.Root>
          <RatingGroup.Root onValueChange={save}>
            <RatingGroup.Label>評価</RatingGroup.Label>
            <RatingGroup.Control>
              <RatingGroup.Item onClick={save} />
            </RatingGroup.Control>
          </RatingGroup.Root>
          <NumberInput.Root onValueChange={save}>
            <NumberInput.Input onChange={save} />
            <NumberInput.Control>
              <NumberInput.IncrementTrigger onClick={save} />
              <NumberInput.DecrementTrigger onClick={save} />
            </NumberInput.Control>
          </NumberInput.Root>
          <Select.Root onValueChange={save}>
            <Select.Control><Select.Trigger onClick={save} /></Select.Control>
            <Select.Positioner><Select.Content>
              <Select.Item onClick={save}><Select.ItemText>選択肢</Select.ItemText></Select.Item>
            </Select.Content></Select.Positioner>
          </Select.Root>
        </ark.div>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    const expected = [
      resolved('package:@ark-ui/react/factory#ark.div', 'click'),
      resolved('package:@ark-ui/react/toggle-group#ToggleGroup.Root', 'change'),
      resolved('package:@ark-ui/react/toggle-group#ToggleGroup.Item', 'click'),
      resolved('package:@ark-ui/react/radio-group#RadioGroup.Root', 'change'),
      resolved('package:@ark-ui/react/radio-group#RadioGroup.Item', 'click'),
      resolved(
        'package:@ark-ui/react/radio-group#RadioGroup.Item',
        'click-capture',
      ),
      resolved(
        'package:@ark-ui/react/radio-group#RadioGroup.ItemHiddenInput',
        'change',
      ),
      resolved('package:@ark-ui/react/rating-group#RatingGroup.Root', 'change'),
      resolved('package:@ark-ui/react/rating-group#RatingGroup.Item', 'click'),
      resolved('package:@ark-ui/react/number-input#NumberInput.Root', 'change'),
      resolved(
        'package:@ark-ui/react/number-input#NumberInput.Input',
        'change',
      ),
      resolved(
        'package:@ark-ui/react/number-input#NumberInput.IncrementTrigger',
        'click',
      ),
      resolved(
        'package:@ark-ui/react/number-input#NumberInput.DecrementTrigger',
        'click',
      ),
      resolved('package:@ark-ui/react/select#Select.Root', 'select'),
      resolved('package:@ark-ui/react/select#Select.Trigger', 'click'),
      resolved('package:@ark-ui/react/select#Select.Item', 'click'),
    ];
    expect(interactions(result)).toHaveLength(expected.length);
    expect(interactions(result)).toEqual(expect.arrayContaining(expected));
  });

  it('withProviderがonValueChangeを書き換えると未解決になる', () => {
    const result = inspect(
      `
        import { Select } from '@/components/elements/select/select';
        export default function Page() { return <Select onValueChange={save} />; }
      `,
      {
        'src/lib/create-style-context.tsx': styleContext.replace(
          '{...elementProps}',
          '{...elementProps} onValueChange={() => {}}',
        ),
      },
    );
    expect(interactions(result)).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
  });
});
