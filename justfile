set default-list

# Bundle the plugin with Rollup
build:
    npm run build

# Rebuild and restart the plugin when sources change
dev:
    npm run watch

# Validate the plugin with the Stream Deck CLI
check:
    npm run validate

# Restart the linked Stream Deck plugin
restart:
    npm run restart

# Follow the plugin log
logs:
    npm run logs-plugin
