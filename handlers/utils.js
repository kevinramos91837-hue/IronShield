
const fs = require('fs');
const path = require('path');

const warningsPath = path.join(__dirname, '../database/warnings.json');

function getWarnings() {
    if (!fs.existsSync(warningsPath)) {
        fs.writeFileSync(warningsPath, '{}');
    }

    return JSON.parse(fs.readFileSync(warningsPath, 'utf8'));
}

function saveWarnings(data) {
    fs.writeFileSync(
        warningsPath,
        JSON.stringify(data, null, 2)
    );
}

function parseDuration(input) {
    const match = input.match(/^(\d+)(s|m|h|d)$/i);
    if (!match) return null;

    const amount = Number(match[1]);
    const units = {
        s: 1000,
        m: 60000,
        h: 3600000,
        d: 86400000
    };

    const duration = amount * units[match[2].toLowerCase()];

    if (duration < 1000 || duration > 2419200000) {
        return null;
    }

    return duration;
}

module.exports = {
    getWarnings,
    saveWarnings,
    parseDuration
};


