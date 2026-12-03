# Pre-commit Hook

Run tests and checks before committing.

---

## Commands

```bash
cd backend && npm test -- --passWithNoTests
```

## Purpose

- Ensure all tests pass before commit
- Prevent broken code from entering version control
- Maintain code quality standards

## Checks

1. Unit tests (Jest)
2. TypeScript compilation
3. Test coverage (if below target, warn but allow commit)

## Skip (Emergency Only)

```bash
git commit --no-verify -m "emergency: description"
```

**Note**: Only use `--no-verify` in true emergencies. Fix tests instead.
