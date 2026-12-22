# Changelog

## [Unreleased]

### Security
- The browser now reaches data only through checked database functions (`migrations/secure_api.sql`), and tokens are stored as hashes. See SECURITY.md.
- A host link replaces "reclaim admin access".
- Quieter console, and the service worker no longer stores train data.

### Fixed
- The demo train could never be created. It now runs in the browser with no server.
- Facebook, WhatsApp, Telegram, Discord and GitHub handles were dropped on join and edit, never shown on cards, and WhatsApp and Discord were missing from exports.
- The main platform's handle was used for the picture but not saved.
- Kicking or clearing people failed once they had an activity entry; a kicked person stayed on screen.
- Guests saw the admin panel after reloading. Lock and unlock were logged the wrong way round.
- Unknown and expired codes showed an empty train. Opening a link did not show the train's name.
- Names with apostrophes and similar characters were shown as HTML codes.
- Missing translations showed as raw keys such as `allRightsReserved`.
- Returning visitors could be stuck on an old version of the app.

### Changed
- `App.js` (4,279 lines) split into small modules with one shared profile form.
- Updates now arrive by refreshing every 5 seconds instead of Supabase Realtime.
- Handles are accepted as usernames or profile links.
- Pictures fall back to locally drawn initials instead of ui-avatars.com.
- Click and profile-view logging, and the public debug page, are gone.

### Added
- Leave a train, end a train, host link, database access tests, unit tests, README screenshots.

## [Shared project move] - 2026-12-02

### Changed
- **Hosting**: moved from Vercel to Cloudflare Workers (static assets, `wrangler.jsonc`) at followtrain.thebooleanjulian.dev; `vercel.json` removed.
- **Shared Supabase project**: data moved to the `followtrain_v2` schema of the shared `thebooleanjulian` project (`migrations/shared_project.sql`). Expired-train cleanup now runs hourly through pg_cron, replacing the cleanup-trains Edge Function and its GitHub Action.

### Added
- **ID Collision Handling**: Automatic retry mechanism for train creation that handles duplicate ID scenarios gracefully
- **Enhanced Database Schema**: Added `locked` and `expires_at` columns to trains table
- **Multi-Platform Support**: Support for Instagram, TikTok, X/Twitter, Facebook, WhatsApp, LinkedIn, YouTube, Telegram, Discord, GitHub, and Twitch
- **Legal Compliance**: Updated footer with copyright notice and terms/privacy links
- **Enhanced Validation**: Platform-specific validation for all 11 social media platforms
- **Admin Features**: Host management capabilities including lock/unlock trains and kick participants
- **Performance Improvements**: Avatar URL caching and rate limiting
- **Export System Refactor**: Unified export interface with toggleable panel
- **Dark Mode Improvements**: Enhanced UI contrast and visibility
- **Smart Autocomplete**: Visual username suggestions with avatar previews for disambiguation
- **Security Enhancement**: Comprehensive input sanitization to prevent prompt injection attacks
- **User Edit Functionality**: Participants can edit their own entries with full form validation
- **Train Rename Feature**: Hosts can rename trains through admin panel
- **Environment Configuration**: `.env` file with Supabase keys for local development
- **Vercel Deployment Fix**: Proper routing configuration for legal text files

### Changed
- **Database Structure**: Extended participants table with multiple platform username fields
- **Error Handling**: More robust error handling with specific collision detection
- **Export UI**: Replaced color-changing buttons with proper checkboxes
- **Documentation**: Updated README with comprehensive feature documentation
- **UI/UX**: Improved button styling and visual hierarchy
- **Input Fields**: Removed problematic autocomplete feature that was causing typing interruptions and false matches
- **Social Media Inputs**: Simplified to regular input fields for better user experience
- **Vercel Configuration**: Updated routing rules to properly serve static text files
- **Legal Page Component**: Enhanced error handling and logging for better debugging

### Fixed
- **Train Creation Reliability**: Eliminated potential failure points from ID collisions
- **Input Validation**: Platform-specific username validation rules
- **Dark Mode Visibility**: QR code button color contrast issues
- **Build Issues**: ESLint warnings and cross-platform compatibility
- **User Experience**: Added visual aids for username disambiguation
- **Legal Pages on Vercel**: Fixed routing configuration to properly serve TERMS.txt and PRIVACY.txt files
- **Static File Serving**: Corrected Vercel routes for .txt files with proper content-type headers
- **Environment Variables**: Created secure .env file setup with proper .gitignore configuration
- **Build Configuration**: Fixed Vercel deployment permission issues by updating build command and clearing build cache