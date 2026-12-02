.PHONY: help setup install test test-unit test-integration test-security clean build build-lambda build-scheduler build-container publish-lambda-image deploy-prd deploy-scheduler pre-deploy

help:
	@echo "Available commands:"
	@echo "  make setup          - Initial project setup"
	@echo "  make install        - Install dependencies"
	@echo "  make build          - Build the shared Lambda container image locally"
	@echo "  make build-lambda   - Build the API and scheduler Lambda image"
	@echo "  make publish-lambda-image - Push the shared image to ECR (requires AWS_PROFILE)"
	@echo "  make test           - Run all tests"
	@echo "  make test-unit      - Run unit tests"
	@echo "  make test-integration - Run integration tests"
	@echo "  make test-security  - Run security checks"
	@echo "  make pre-deploy     - Prepare for deployment (build + test)"
	@echo "  make deploy-prd     - Publish the image; review Terraform before activating it"
	@echo "  make deploy-scheduler - Publish the shared API/scheduler image"
	@echo "  make clean          - Clean build artifacts"

setup: install
	@echo "✅ Project setup complete!"

install:
	@echo "📦 Installing backend dependencies..."
	cd backend && npm install
	@echo "📦 Installing frontend dependencies..."
	@echo "✅ Dependencies installed"

build: build-container
	@echo "✅ Lambda container image built"

build-lambda: build-container

build-scheduler: build-container

build-container:
	docker build --pull --platform linux/amd64 -f backend/Dockerfile -t rsspresso-lambda:local backend

publish-lambda-image:
	bash backend/scripts/push-container-image.sh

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

deploy-prd: publish-lambda-image
	@echo "Image published. Review and apply infra/environments/prd with the published lambda_image_tag to activate the ECR Lambdas."

deploy-scheduler: publish-lambda-image
	@echo "The shared image contains both handlers. Review and apply the PRD Terraform configuration to activate it."

clean:
	@echo "🧹 Cleaning build artifacts..."
	rm -rf backend/dist
	rm -rf backend/node_modules
	rm -rf infra/environments/prd/.terraform
	@echo "✅ Clean complete"
