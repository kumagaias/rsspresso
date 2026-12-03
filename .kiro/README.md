# RSSPresso Kiro Configuration

This directory contains Kiro-specific configuration for the RSSPresso project.

---

## Directory Structure

```
.kiro/
├── README.md                           # This file
├── specs/                              # Project specifications
│   ├── requirements.md                 # Feature requirements
│   ├── design.md                       # Technical design
│   └── tasks.md                        # Task breakdown
├── steering/                           # Project-specific guidelines
│   ├── rsspresso-architecture.md       # Architecture overview
│   └── testing-rsspresso.md            # Testing standards
└── hooks/                              # Event-triggered guidance
    ├── pre-commit.md                   # Pre-commit checks
    ├── post-test.md                    # Post-test actions
    └── on-error.md                     # Error troubleshooting
```

---

## Steering Files

Steering files provide context-specific guidance for Kiro AI agent.

### `rsspresso-architecture.md`

**When to use**: Include when working on:
- System architecture changes
- API design decisions
- Database schema modifications
- Deployment planning
- Infrastructure changes

**Activate**: Type `#rsspresso-architecture` in chat

### `testing-rsspresso.md`

**When to use**: Include when:
- Writing new tests
- Debugging test failures
- Improving test coverage
- Setting up test infrastructure

**Activate**: Type `#testing-rsspresso` in chat

---

## Hooks

Hooks are event-triggered prompts that guide Kiro's behavior.

### `pre-commit.md`

**Trigger**: Before every commit
**Purpose**: Run tests and quality checks
**Actions**: Execute `npm test` in backend/

### `post-test.md`

**Trigger**: After running tests
**Purpose**: Generate reports and suggest improvements
**Actions**: Check coverage, suggest docs for failures

### `on-error.md`

**Trigger**: When errors occur
**Purpose**: Provide quick troubleshooting guidance
**Actions**: Match error patterns, suggest solutions

---

## Usage Tips

### Activating Steering

Include steering files in your conversation:
```
#rsspresso-architecture
How should I structure the new analytics endpoint?
```

### Multiple Steering Files

Combine multiple contexts:
```
#rsspresso-architecture #testing-rsspresso
Add an endpoint for user preferences with tests
```

### Global + Project Steering

Global steering (from `~/.kiro/steering/`) is always active.
Project steering takes precedence when conflicts exist.

**Global steering active:**
- `tech.md` - General technical practices
- `security-policies.md` - Security guidelines
- `deployment-workflow.md` - Git workflow and deployment
- `testing-standards.md` - General testing principles
- `language.md` - Language configuration (Japanese chat)

---

## Customization

### Adding New Steering

Create new `.md` files in `.kiro/steering/`:
```bash
touch .kiro/steering/my-custom-guide.md
```

Activate with: `#my-custom-guide`

### Adding New Hooks

Create new `.md` files in `.kiro/hooks/`:
```bash
touch .kiro/hooks/pre-push.md
```

Hooks are documentation-based - Kiro reads and follows them.

---

## Best Practices

### Keep Steering Focused

- Each steering file covers one domain
- Avoid duplicating global steering
- Link to related steering files

### Keep Hooks Actionable

- Provide concrete commands
- Include common error patterns
- Link to relevant docs

### Version Control

- Commit all `.kiro/` changes
- Review steering updates in PRs
- Document breaking changes

---

## Related Documentation

**Global Steering:**
- `~/.kiro/steering/README.md` - Steering documentation
- `https://kiro.dev/docs/steering/` - Official steering guide

**Project Docs:**
- `README.md` - Project overview
- `docs/` - Detailed documentation
- `history/` - Development history

---

## Questions?

Ask Kiro:
```
How do I use steering files?
Show me available project-specific steering
Explain the difference between hooks and steering
```
