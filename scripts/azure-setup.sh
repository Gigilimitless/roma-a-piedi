#!/usr/bin/env bash
# One-time setup for the A Piedi audio guides. Run on your Mac:  bash azure-setup.sh
# Needs: Azure CLI (az) and GitHub CLI (gh), both logged in.
# Creates a FREE (F0) Azure AI Speech resource, stores its key + region as GitHub
# repo secrets (the key goes straight from az to gh, it is never printed), then
# starts the workflow that generates the MP3s.
set -euo pipefail

REPO="Gigilimitless/roma-a-piedi"
RG="${RG:-rg-apiedi}"
NAME="${NAME:-apiedi-speech}"
LOC="${LOC:-westeurope}"
SKU="${SKU:-F0}"   # F0 = free (0.5M chars/month). Only one F0 Speech resource per subscription: use SKU=S0 if you already have one.

command -v az >/dev/null || { echo "Install Azure CLI first: brew install azure-cli"; exit 1; }
command -v gh >/dev/null || { echo "Install GitHub CLI first: brew install gh"; exit 1; }
az account show -o none 2>/dev/null || az login -o none
gh auth status >/dev/null 2>&1 || gh auth login

echo "Azure subscription: $(az account show --query name -o tsv)"
if [ "$(az provider show -n Microsoft.CognitiveServices --query registrationState -o tsv 2>/dev/null)" != "Registered" ]; then
  echo "Registering Microsoft.CognitiveServices on this subscription (one-time, can take 1-3 minutes)..."
  az provider register -n Microsoft.CognitiveServices --wait -o none
fi

echo "Creating resource group ${RG} in ${LOC}..."
az group create -n "${RG}" -l "${LOC}" -o none

if az cognitiveservices account show -n "${NAME}" -g "${RG}" -o none 2>/dev/null; then
  echo "Speech resource ${NAME} already exists, reusing it."
else
  echo "Creating Speech resource ${NAME} (SKU ${SKU})..."
  az cognitiveservices account create -n "${NAME}" -g "${RG}" -l "${LOC}" --kind SpeechServices --sku "${SKU}" --yes -o none
fi

echo "Saving key and region as GitHub secrets on ${REPO}..."
az cognitiveservices account keys list -n "${NAME}" -g "${RG}" --query key1 -o tsv | gh secret set AZURE_SPEECH_KEY -R "${REPO}"
gh secret set AZURE_SPEECH_REGION -R "${REPO}" -b "${LOC}"

echo "Starting audio generation..."
gh workflow run tts.yml -R "${REPO}"
sleep 5
gh run list -R "${REPO}" -w tts.yml -L 1
echo "Done. Audio appears in the app a few minutes after the run turns green."
