.PHONY: help setup install test test-unit test-integration test-security clean build deploy-dev deploy-prod

help:
	@echo "Available commands:"
	@echo "  make setup          - Initial project setup"
	@echo "  make install        - Install dependencies"
	@echo "  make build          - Build all components"
	@echo "  make test           - Run all tests"
	@echo "  make test-unit      - Run unit tests"
	@echo "  make test-integration - Run integration tests"
	@echo "  make test-security  - Run security checks"
	@echo "  make deploy-prod    - Deploy to production"
	@echo "  make clean          - Clean build artifacts"

setup: install
	@echo "✅ Project setup complete!"

install:
	@echo "📦 Installing backend dependencies..."
	cd backend && npm install
	@echo "📦 Installing frontend dependencies..."
	@echo "✅ Dependencies installed"

build:
	@echo "🔨 Building backend..."
	cd backend && npm run build
	@echo "✅ Build complete"

test: test-unit test-security

test-unit:
	@echo "🧪 Running unit tests..."
	cd backend && npm test -- --passWithNoTests
	@echo "✅ Unit tests passed"

test-integration:
	@echo "🧪 Running integration tests..."
	cd backend && npm run test:integration
	@echo "✅ Integration tests passed"

test-security:
	@echo "🔒 Running security checks..."
	cd backend && npm audit --production
	@echo "✅ Security checks passed"

deploy-prod:
	@echo "🚀 Deploying to production..."
	@echo "⚠️  This will deploy to AWS. Continue? [y/N]"
	@read -p "" response; \
	if [ "$$response" = "y" ]; then \
		cd infra/environments/prod && terraform apply; \
	else \
		echo "❌ Deployment cancelled"; \
	fi

clean:
	@echo "🧹 Cleaning build artifacts..."
	rm -rf backend/dist
	rm -rf backend/node_modules
	@echo "✅ Clean complete"
