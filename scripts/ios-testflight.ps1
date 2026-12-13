# Build the iOS app in the EAS cloud and send it to TestFlight, in one command:
#   npm run ios:testflight
#
# Works from Windows: the build runs on Expo's Mac servers, not on this computer.
# Run it in an interactive terminal: the first time, EAS asks for the Expo login
# and the Apple ID password / 2FA (an app-specific password works).
#
# The build number goes up by one on every run (EAS keeps it: appVersionSource
# "remote" + autoIncrement in eas.json), so App Store Connect never rejects a
# repeated number. If the very first upload is rejected because the number
# already exists, set it once above the last TestFlight build and run again:
#   npx eas-cli build:version:set --platform ios
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not $env:EXPO_APPLE_ID) { $env:EXPO_APPLE_ID = 'jacob@pi2701.com' }

Write-Host ''
Write-Host 'pi 2701 - iOS build to TestFlight' -ForegroundColor Cyan
Write-Host ''

# Build exactly what is on GitHub main, so the test matches what was merged.
git fetch origin main
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
$dirty = git status --porcelain --untracked-files=no
if ($branch -ne 'main') {
  Write-Host "You are on branch '$branch', not main." -ForegroundColor Yellow
  Write-Host 'Run:  git checkout main   and then run this again.' -ForegroundColor Yellow
  exit 1
}
if ($dirty) {
  Write-Host 'There are uncommitted changes in this folder:' -ForegroundColor Yellow
  git status --short --untracked-files=no
  Write-Host 'Commit or stash them first, so the build is exactly main.' -ForegroundColor Yellow
  exit 1
}
git pull --ff-only origin main
Write-Host "Building commit: $(git log --oneline -1)" -ForegroundColor Cyan
Write-Host ''

npm ci --no-audit --no-fund

# --auto-submit uploads the finished build to App Store Connect / TestFlight.
npx eas-cli@latest build --platform ios --profile production --auto-submit --wait

Write-Host ''
Write-Host 'Done. Apple processes the build for about 10-30 minutes.' -ForegroundColor Green
Write-Host 'Then it shows up in the TestFlight app on the iPhone (same Apple account / testers list).' -ForegroundColor Green
