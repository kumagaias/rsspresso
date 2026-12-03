# On-file-save Hook

Actions to take when files are saved.

---

## Purpose

- Maintain code quality in real-time
- Auto-format code
- Run relevant tests

## Actions by File Type

### TypeScript/JavaScript Files

**Format:**
```bash
# Auto-format with Prettier (if configured)
npx prettier --write <file>
```

**Lint:**
```bash
# Run ESLint on saved file
cd backend && npx eslint <file>
```

**Test:**
```bash
# Run tests related to saved file
cd backend && npm test -- <test-file>
```

### Terraform Files

**Format:**
```bash
terraform fmt <file>
```

**Validate:**
```bash
cd infra/environments/prd && terraform validate
```

### Markdown Files

**Lint:**
```bash
# Check markdown syntax (if markdownlint configured)
npx markdownlint <file>
```

## Best Practices

- Keep auto-formatting enabled in IDE
- Run relevant tests after major changes
- Validate infrastructure files before commit

## Configuration

This is a documentation hook. Configure your IDE to auto-format on save:

**VS Code (settings.json):**
```json
{
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  }
}
```
