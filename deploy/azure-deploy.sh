#!/usr/bin/env bash
set -euo pipefail

# Script deploy ArsipCloud ke Microsoft Azure (Azure for Students / Free Tier)
# Prasyarat: Azure CLI (`az login`) sudah terautentikasi dan Docker image sudah di-push ke GHCR (gratis).

RESOURCE_GROUP="${AZURE_RESOURCE_GROUP:-rg-arsipcloud}"
LOCATION="${AZURE_REGION:-southeastasia}"
STORAGE_ACCOUNT="${AZURE_STORAGE_ACCOUNT:-stgarsipcloud$RANDOM}"
CONTAINER_NAME="${AZURE_STORAGE_CONTAINER:-documents}"
ACA_ENV="${ACA_ENV_NAME:-env-arsipcloud}"
APP_NAME="${CONTAINER_APP_NAME:-arsipcloud-app}"
IMAGE_URL="${CONTAINER_IMAGE:-ghcr.io/wiratamarkt/cloud-computing-salsa:latest}"
JWT_SECRET_VALUE="${JWT_SECRET:-$(openssl rand -hex 32)}"
DATABASE_URL_VALUE="${DATABASE_URL:-}"

echo "[1/5] Membuat Resource Group: $RESOURCE_GROUP ($LOCATION)"
az group create --name "$RESOURCE_GROUP" --location "$LOCATION"

echo "[2/5] Membuat Azure Storage Account & Private Blob Container: $STORAGE_ACCOUNT/$CONTAINER_NAME"
az storage account create \
  --name "$STORAGE_ACCOUNT" \
  --resource-group "$RESOURCE_GROUP" \
  --location "$LOCATION" \
  --sku Standard_LRS \
  --kind StorageV2 \
  --allow-blob-public-access false

STORAGE_CONN=$(az storage account show-connection-string \
  --name "$STORAGE_ACCOUNT" \
  --resource-group "$RESOURCE_GROUP" \
  --query connectionString -o tsv)

az storage container create \
  --name "$CONTAINER_NAME" \
  --connection-string "$STORAGE_CONN" \
  --public-access off

echo "[3/5] Membuat Azure Container Apps Environment: $ACA_ENV"
az containerapp env create \
  --name "$ACA_ENV" \
  --resource-group "$RESOURCE_GROUP" \
  --location "$LOCATION"

echo "[4/5] Deploy Container App dengan HTTPS publik & Scale-to-Zero (Consumption)"
SECRETS=(
  "jwt-secret=$JWT_SECRET_VALUE"
  "azure-storage-conn=$STORAGE_CONN"
)
ENV_VARS=(
  "NODE_ENV=production"
  "PORT=3000"
  "JWT_SECRET=secretref:jwt-secret"
  "AZURE_STORAGE_CONNECTION_STRING=secretref:azure-storage-conn"
  "AZURE_STORAGE_CONTAINER=$CONTAINER_NAME"
  "AZURE_RESOURCE_GROUP=$RESOURCE_GROUP"
  "AZURE_REGION=$LOCATION"
  "CONTAINER_APP_NAME=$APP_NAME"
  "CONTAINER_APP_REVISION=rev-1"
)

if [ -n "$DATABASE_URL_VALUE" ]; then
  SECRETS+=("db-url=$DATABASE_URL_VALUE")
  ENV_VARS+=("DATABASE_URL=secretref:db-url")
fi

az containerapp create \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --environment "$ACA_ENV" \
  --image "$IMAGE_URL" \
  --target-port 3000 \
  --ingress external \
  --min-replicas 0 \
  --max-replicas 2 \
  --cpu 0.25 \
  --memory 0.5Gi \
  --secrets "${SECRETS[@]}" \
  --env-vars "${ENV_VARS[@]}"

echo "[5/5] URL publik aplikasi:"
az containerapp show \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query properties.configuration.ingress.fqdn -o tsv
