#!/bin/bash
set -e

echo "🔨 Building Lambda function..."

# Clean previous build
rm -rf dist
rm -f lambda.zip

# Build TypeScript
npm run build

# Create deployment package
cd dist
zip -r ../lambda.zip .
cd ..

# Copy to Terraform directory
cp lambda.zip ../infra/environments/prod/

echo "✅ Build complete: lambda.zip"
