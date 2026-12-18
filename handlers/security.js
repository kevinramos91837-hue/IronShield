
const fs = require('fs');
const path = require('path');
const {
    EmbedBuilder,
    PermissionFlagsBits,
    AuditLogEvent
} = require('discord.js');

const FILE = path.join(__dirname, '../database/security.json');
const ALLY_ROLE_ID = process.env.ALLY_ROLE_ID;

const spamUsers = new Map();
const raidJoins = new Map();

function load() {
    try {
        if (!fs.existsSync(FILE)) {
            fs.writeFileSync(FILE, '{}');
        }
        return JSON.parse(fs.readFileSync(FILE, 'utf8'));
    } catch (error) {
        console.error('[SECURITY] Error leyendo la base de datos:', error);
        return {};
    }
}

function save(data) {
    fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

function getSettings(guildId) {
    const data = load();

    if (!data[guildId]) {
        data[guildId] = {
            antispam: false,
            antilink: false,
            antiraid: false,
            antibot: false,
            antimention: false,
            antinuke: false,
            whitelist: [],
            reportChannel: null,
            raidThreshold: 8,
            raidWindow: 10000,
            logChannel: null
        };
        save(data);
    }

    return data[guildId];
}

function saveGuildSettings(guildId, settings) {
    const data = load();
    data[guildId] = settings;
    save(data);
}

function isStaff(member) {
    if (!member) return false;

    return member.permissions.has(PermissionFlagsBits.Administrator) ||
        member.permissions.has(PermissionFlagsBits.ManageMessages) ||
        member.permissions.has(PermissionFlagsBits.ModerateMembers);
}

function isWhitelisted(member, settings) {
    if (!member || !settings.whitelist) return false;
    return settings.whitelist.some(item =>
        item.type === 'user' && item.id === member.id ||
        item.type === 'role' && member.roles.cache.has(item.id)
    );
}

function canSendLinks(member) {
    if (!member) return false;

    return isStaff(member) ||
        member.roles.cache.has(ALLY_ROLE_ID);
}

function normalizeText(text) {
    return text
        .toLowerCase()
        .normalize('NFKC')
        .replace(/[\u200B-\u200F\uFEFF]/g, '')
        .replace(/\[\s*\.\s*\]|\(\s*\.\s*\)|\{\s*\.\s*\}/g, '.')
        .replace(/\s+dot\s+/g, '.')
        .replace(/\s*\.\s*/g, '.')
        .replace(/\s*\/\s*/g, '/')
        .replace(/hxxps?/g, 'https')
        .replace(/\s*:\s*/g, ':');
}

function containsLink(text) {
    const normalized = normalizeText(text);

    const patterns = [
        /https?:\/\//i,
        /www\./i,
        /discord\.gg\//i,
        /discord(?:app)?\.com\/invite\//i,
        /(?:^|\s)[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s]*)?/i
    ];

    return patterns.some(regex => regex.test(normalized));
}

async function notify(guild, title, description, color = 0x5865F2) {
    const settings = getSettings(guild.id);
    const channel = settings.logChannel
        ? guild.channels.cache.get(settings.logChannel)
        : null;

    const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle(title)
        .setDescription(description)
        .setTimestamp();

    if (guild.client.user) {
        embed.setThumbnail(guild.client.user.displayAvatarURL());
        embed.setFooter({
            text: 'ADMIN BOT • Security System',
            iconURL: guild.client.user.displayAvatarURL()
        });
    }

    if (channel && channel.isTextBased()) {
        await channel.send({ embeds: [embed] }).catch(() => {});
    } else {
        console.log(`[SECURITY] ${title}: ${description}`);
    }
}

async function onMessage(message) {
    if (!message.guild || message.author.bot || !message.member) return;

    const settings = getSettings(message.guild.id);

    // ANTI-LINK
    if (
        settings.antilink &&
        containsLink(message.content) &&
        !canSendLinks(message.member)
    ) {
        await message.delete().catch(() => {});

        await notify(
            message.guild,
            'Enlace bloqueado',
            `**Usuario:** ${message.author.tag}\n**Canal:** ${message.channel}\n**Motivo:** Enlace no autorizado.`,
            0xED4245
        );

        return;
    }

    // ANTI-MENTION
    if (settings.antimention && !isStaff(message.member) && !isWhitelisted(message.member, settings)) {
        const mentionCount = message.mentions.users.size + message.mentions.roles.size;
        if (mentionCount >= 5) {
            await message.delete().catch(() => {});
            await notify(message.guild, 'Exceso de menciones bloqueado',
                '**Usuario:** ' + message.author.tag + '\\n**Canal:** ' + message.channel + '\\n**Menciones detectadas:** ' + mentionCount,
                0xED4245);
            return;
        }
    }

    // ANTI-SPAM
    if (settings.antispam) {
        const key = `${message.guild.id}:${message.author.id}`;
        const now = Date.now();

        let userData = spamUsers.get(key) || [];
        userData = userData.filter(time => now - time < 5000);
        userData.push(now);

        spamUsers.set(key, userData);

        if (userData.length >= 5) {
            spamUsers.delete(key);

            await message.delete().catch(() => {});

            await message.member.timeout(
                60 * 1000,
                'Sistema anti-spam'
            ).catch(() => {});

            await notify(
                message.guild,
                'Anti-spam activado',
                `**Usuario:** ${message.author.tag}\n**Sanción:** Timeout de 1 minuto.`,
                0xED4245
            );
        }
    }
}

async function onAuditLogEntry(entry, guild) {
    const settings = getSettings(guild.id);
    if (!settings.antinuke || !entry.executorId) return;

    const destructiveActions = [
        AuditLogEvent.ChannelDelete,
        AuditLogEvent.RoleDelete,
        AuditLogEvent.GuildUpdate,
        AuditLogEvent.MemberBanAdd,
        AuditLogEvent.BotAdd,
        AuditLogEvent.WebhookCreate,
        AuditLogEvent.WebhookDelete,
        AuditLogEvent.IntegrationDelete
    ];
    if (!destructiveActions.includes(entry.action)) return;

    const executor = await guild.members.fetch(entry.executorId).catch(() => null);
    if (!executor || executor.id === guild.ownerId || isWhitelisted(executor, settings)) return;

    await notify(guild, 'ALERTA ANTI-NUKE',
        '**Acción detectada:** ' + entry.action + '\\n**Responsable:** ' + executor.user.tag + '\\n**ID:** ' + executor.id + '\\nSe detectó una acción administrativa sensible. Revisá el registro de auditoría.',
        0xED4245);
}

async function onMemberAdd(member) {
    const settings = getSettings(member.guild.id);

    // ANTI-BOT
    if (settings.antibot && member.user.bot) {
        await member.kick('Sistema anti-bot activado').catch(() => {});

        await notify(
            member.guild,
            'Bot bloqueado',
            `Se bloqueó la entrada de **${member.user.tag}**.`,
            0xED4245
        );

        return;
    }

    // ANTI-RAID
    if (settings.antiraid) {
        const now = Date.now();
        const guildId = member.guild.id;

        let joins = raidJoins.get(guildId) || [];
        joins = joins.filter(time => now - time < settings.raidWindow);
        joins.push(now);

        raidJoins.set(guildId, joins);

        if (joins.length >= settings.raidThreshold) {
            raidJoins.set(guildId, []);

            await notify(
                member.guild,
                'Posible RAID detectado',
                `Se detectaron **${settings.raidThreshold} entradas** en un período de 10 segundos. Revisá el servidor.`,
                0xED4245
            );
        }
    }
}

module.exports = {
    getSettings,
    save,
    load,
    saveGuildSettings,
    onMessage,
    onMemberAdd,
    onAuditLogEntry
};

