import * as styles from './styles';

type FilterSectionProps = {
  label: string;
  children: React.ReactNode;
};

/**
 * フィルターセクションコンポーネント
 * ラベルと子要素を並べる（項目の「すべて表示」は FilterCheckboxList が持つ）
 */
export const FilterSection = ({ label, children }: FilterSectionProps) => {
  return (
    <div className={styles.filterSection}>
      <span className={styles.filterSection_label}>{label}</span>
      <div className={styles.filterSection_content}>{children}</div>
    </div>
  );
};
