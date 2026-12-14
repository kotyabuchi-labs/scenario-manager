// issue 自動対応パイプラインのラベル定義（単一ソース）
// ラベル作成スクリプトと各ワークフローの両方から参照する。
const LABELS = {
  DRAFT: '起票',
  INVESTIGATING: '調査中',
  INVESTIGATED: '調査済み',
  APPROVED: '承認済み',
  WORKING: '作業中',
  REVIEWING: 'レビュー中',
  DONE: '完了',
  NEEDS_INFO: '要確認',
};

// パイプラインの状態ラベル（1つの issue に同時に付くのは1つだけ）
const STATE_LABELS = Object.values(LABELS);

// 前提の issue / PR が片付くまで待っている印（状態ラベルとは別に、起票・承認済みと一緒に付く）
const WAITING_LABEL = '前提待ち';

// 優先度ラベル（上ほど先に処理する）
const PRIORITY_ORDER = ['priority:high', 'priority:mid', 'priority:low'];

// Claude の調査レポートなど、ワークフローが投稿するコメントの目印
const REPORT_MARKER = '<!-- issue-pipeline:report -->';
const WAITING_MARKER = '<!-- issue-pipeline:waiting -->';
// CI の失敗を Claude が直しにいった回数を数えるため、PR に残すコメントの目印
const CI_FIX_MARKER = '<!-- issue-pipeline:ci-fix -->';

module.exports = {
  LABELS,
  STATE_LABELS,
  WAITING_LABEL,
  PRIORITY_ORDER,
  REPORT_MARKER,
  WAITING_MARKER,
  CI_FIX_MARKER,
};
