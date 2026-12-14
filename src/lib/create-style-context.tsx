'use client';

import {
  createContext,
  type ElementType,
  type ForwardRefExoticComponent,
  forwardRef,
  type PropsWithoutRef,
  type RefAttributes,
  useContext,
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
      throw new Error(
        'useStyleContext must be used within a StyleContext.Provider',
      );
    }
    return context;
  };

  // biome-ignore lint/suspicious/noExplicitAny: 型の柔軟性のため
  const withProvider = <TRef, TProps extends { className?: any }>(
    Component: ElementType,
    slot: string,
  ): ForwardRefExoticComponent<
    PropsWithoutRef<TProps> & RefAttributes<TRef>
  > => {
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
            className={
              className ? `${slotClassName} ${className}` : slotClassName
            }
            {...elementProps}
          />
        </StyleContext.Provider>
      );
    });

    StyledComponent.displayName = `Styled${(Component as { displayName?: string; name?: string }).displayName || (Component as { name?: string }).name || 'Component'}`;
    return StyledComponent as ForwardRefExoticComponent<
      PropsWithoutRef<TProps> & RefAttributes<TRef>
    >;
  };

  // biome-ignore lint/suspicious/noExplicitAny: 型の柔軟性のため
  const withContext = <TRef, TProps extends { className?: any }>(
    Component: ElementType,
    slot: string,
  ): ForwardRefExoticComponent<
    PropsWithoutRef<TProps> & RefAttributes<TRef>
  > => {
    const StyledComponent = forwardRef<TRef, TProps>((props, ref) => {
      const { className, ...rest } = props;
      const styles = useStyleContext();
      const slotClassName = styles[slot];

      return (
        <Component
          ref={ref}
          className={
            className ? `${slotClassName} ${className}` : slotClassName
          }
          {...rest}
        />
      );
    });

    StyledComponent.displayName = `Styled${(Component as { displayName?: string; name?: string }).displayName || (Component as { name?: string }).name || 'Component'}`;
    return StyledComponent as ForwardRefExoticComponent<
      PropsWithoutRef<TProps> & RefAttributes<TRef>
    >;
  };

  return {
    withProvider,
    withContext,
  };
};
