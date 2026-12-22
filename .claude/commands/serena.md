---
allowed-tools: Read, Glob, Grep, Edit, Write, Bash, mcp__serena__initial_instructions, mcp__serena__get_symbols_overview, mcp__serena__find_symbol, mcp__serena__find_declaration, mcp__serena__find_implementations, mcp__serena__find_referencing_symbols, mcp__serena__get_diagnostics_for_file, mcp__serena__replace_symbol_body, mcp__serena__insert_after_symbol, mcp__serena__insert_before_symbol, mcp__serena__rename_symbol, mcp__serena__replace_content, mcp__serena__safe_delete_symbol, mcp__serena__list_memories, mcp__serena__read_memory, mcp__serena__write_memory, mcp__context7__resolve-library-id, mcp__context7__query-docs
description: Serena MCP のシンボル単位のツールで、アドホックな調査・設計・実装を進める
argument-hint: "<問題> [-c] [-s] [-r]"
---

# /serena

`$ARGUMENTS` の問題を、Serena MCP のシンボル単位のツールを使って調べ、解決する。ファイル全体を読むより、必要なシンボルと参照だけを読む方が文脈を節約できる。

| オプション | 意味 |
|---|---|
| `-c` | 調査だけを行い、コードは変えない（レビュー・最適化の検討） |
| `-s` | 実装まで行う |
| `-r` | ライブラリの選定や使い方が関わるので、Context7 で最新のドキュメントを調べてから進める |

- 要件定義書の criteria から作る実装は `/exec-plan`、不具合は `/fix-bug` で進める。
- 最後に、分かったこと、変えたこと（`-s`）、残る判断を報告する。
