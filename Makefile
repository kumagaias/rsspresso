.PHONY: help setup install test test-unit test-integration test-security clean build build-lambda build-scheduler deploy-prd pre-deploy

help:
	@echo "Available commands:"
	@echo "  make setup          - Initial project setup"
	@echo "  make install        - Install dependencies"
	@echo "  make build          - Build all components"
	@echo "  make build-lambda   - Build API Lambda function"
	@echo "  make build-scheduler - Build scheduler Lambda function"
	@echo "  make test           - Run all tests"
	@echo "  make test-unit      - Run unit tests"
	@echo "  make test-integration - Run integration tests"
	@echo "  make test-security  - Run security checks"
	@echo "  make pre-deploy     - Prepare for deployment (build + test)"
	@echo "  make deploy-prd     - Deploy to production"
	@echo "  make clean          - Clean build artifacts"

setup: install
	@echo "✅ Project setup complete!"

install:
	@echo "📦 Installing backend dependencies..."
	cd backend && npm install
	@echo "📦 Installing frontend dependencies..."
	@echo "✅ Dependencies installed"

build: build-lambda build-scheduler
	@echo "✅ All builds complete"

build-lambda:
	@echo "🔨 Building API Lambda function..."
	cd backend && npm run build
	cd backend && zip -r ../infra/environments/prd/lambda.zip dist node_modules package.json
	@echo "✅ API Lambda built: infra/environments/prd/lambda.zip"

build-scheduler:
	@echo "🔨 Building scheduler Lambda function..."
	cd backend && npx esbuild src/scheduler.ts --bundle --platform=node --target=node20 --outfile=dist/scheduler.js --external:aws-sdk
	cd backend/dist && zip -r ../../infra/environments/prd/scheduler.zip scheduler.js
	@echo "✅ Scheduler Lambda built: infra/environments/prd/scheduler.zip"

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

pre-deploy: build test
	@echo "✅ Ready to deploy!"

deploy-prd: pre-deploy
	@echo "🚀 Deploying to production..."
	cd infra/environments/prd && terraform init
	cd infra/environments/prd && terraform apply
	@echo "✅ Deployment complete!"
	@echo ""
	@echo "📝 Next steps:"
	@echo "1. Add DNS validation records to Route53"
	@echo "2. Wait for ACM certificate validation"
	@echo "3. Upload frontend: aws s3 sync frontend/ s3://rsspresso-web-prd/"
	@echo "4. Test MCP endpoint: https://api.rsspresso.kumagaias.com/mcp"

clean:
	@echo "🧹 Cleaning build artifacts..."
	rm -rf backend/dist
	rm -rf backend/node_modules
	rm -rf infra/environments/prd/lambda.zip
	rm -rf infra/environments/prd/scheduler.zip
	rm -rf infra/environments/prd/.terraform
	@echo "✅ Clean complete"
