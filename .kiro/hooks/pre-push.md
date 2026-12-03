# Pre-push Hook

Run comprehensive checks before pushing to remote.

---

## Purpose

- Ensure code quality before sharing with team
- Catch issues before CI/CD pipeline
- Verify security and dependencies

## Checks

### 1. Test Suite
```bash
cd backend && npm test
```
All tests must pass.

### 2. Security Audit
```bash
cd backend && npm audit --audit-level=high
```
No high or critical vulnerabilities allowed.

### 3. Type Check
```bash
cd backend && npx tsc --noEmit
```
No TypeScript errors.

### 4. Build Verification
```bash
cd backend && npm run build
```
Ensure code compiles successfully.

## Failure Handling

If any check fails:
1. Fix the issue locally
2. Re-run checks
3. Commit fixes if needed
4. Push again

## Skip (Emergency Only)

```bash
git push --no-verify
```

**Warning**: Skipping pre-push checks can break CI/CD and affect other developers.

## Note

This hook is documentation-based. To enforce automatically, create `.git/hooks/pre-push`:

```bash
#!/bin/sh
cd backend && npm test && npm audit --audit-level=high
```
