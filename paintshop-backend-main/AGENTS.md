# AGENTS.md

## Code Style
- **No file-level or line-level comments** are allowed in any source code file.
- Only **method-level docstrings/comments** describing inputs, outputs, and behavior are permitted.
- Never leave commented-out code blocks; delete them.

## Git & Commits
- Write concise, imperative subject lines (under 50 characters, no trailing punctuation).
- Separate subject and body with a blank line.
- Wrap commit body at 72 characters. Omit the body entirely if the subject line is self-explanatory.

## Error Handling & Types
- Always use explicit type hints for function signatures.
- Never use bare `except:` clauses; catch specific exceptions and log or re-raise appropriately.

## Documentation & Context
- Before making architectural changes, consult `docs/03_DECISIONS_ADR.md` and `docs/02_ARCHITECTURE.md`.
- When updating system components, keep `docs/STATUS.md` and relevant markdown files in `docs/` synchronized with code changes.
