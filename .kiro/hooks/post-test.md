# Post-test Hook

Actions to take after running tests.

---

## Purpose

- Generate coverage reports
- Update coverage badges (future)
- Archive test results

## Actions

1. If coverage < 60%, print warning:
   ```
   ⚠️  Test coverage is below 60% target
   Run: npm test -- --coverage
   Focus on: lib/auth.ts, lib/chat-ai.ts, lib/cognito.ts
   ```

2. If tests failed, suggest relevant docs:
   ```
   ❌ Tests failed
   See: .kiro/steering/testing-rsspresso.md
   Common issues: AWS SDK mocking, async handling
   ```

## Implementation

This is a documentation hook - Kiro will follow these guidelines when tests run.
