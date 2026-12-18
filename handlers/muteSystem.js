
const {
    EmbedBuilder,
    PermissionFlagsBits,
    AuditLogEvent
} = require('discord.js');
const expectedRoleRemovals = new Set();
const security = require('./security');

const DENIED_PERMISSIONS = [
    'SendMessages',
    'SendMessagesInThreads',
    'CreatePublicThreads',
    'CreatePrivateThreads',
    'AddReactions',
    'Speak',
    'Stream',
    'UseApplicationCommands',
    'SendVoiceMessages',
    'Connect',
    'UseVAD',
    'RequestToSpeak',
    'SendTTSMessages',
    'UseExternalStickers',
    'UseSoundboard',
    'UseExternalSounds',
    'SendPolls',
    'UseExternalApps'
];
function getGuildSettings(guildId) {
    const data = security.load();

    if (!data[guildId]) {
        security.getSettings(guildId);
        return getGuildSettings(guildId);
    }

    if (!data[guildId].mutes) data[guildId].mutes = {};
    if (!data[guildId].muteRoleId) data[guildId].muteRoleId = null;

    security.save(data);
    return data[guildId];
}

function updateGuildSettings(guildId, callback) {
    const data = security.load();

    if (!data[guildId]) {
        security.getSettings(guildId);
        return updateGuildSettings(guildId, callback);
    }

    if (!data[guildId].mutes) data[guildId].mutes = {};

    callback(data[guildId]);
    security.save(data);
}

function parseMuteDuration(value) {
    if (!value) return null;

    const match = value.match(/^(\d+)(s|m|h|d)$/i);
    if (!match) return null;

    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();

    const multipliers = {
        s: 1000,
        m: 60000,
        h: 3600000,
        d: 86400000
    };

    const duration = amount * multipliers[unit];

    if (!Number.isSafeInteger(duration) || duration <= 0) return null;
    if (duration > 28 * 86400000) return null;

    return duration;
}

async function sendMuteLog(guild, title, description, color = 0xED4245) {
    try {
        const settings = security.getSettings(guild.id);
        if (!settings.logChannel) return;

        const channel = guild.channels.cache.get(settings.logChannel);
        if (!channel?.isTextBased()) return;

        const embed = new EmbedBuilder()
            .setColor(color)
            .setTitle(title)
            .setDescription(description)
            .setTimestamp()
            .setFooter({ text: 'IRONSHIELD • Moderation System' });

        await channel.send({
            embeds: [embed],
            allowedMentions: { parse: [] }
        });
    } catch (error) {
        console.error('[MUTE LOG ERROR]', error);
    }
}


async function configureMuteRole(guild, role) {
    if (!role || role.managed) {
        throw new Error('El rol no es válido.');
    }

    const botMember = guild.members.me;

    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
        throw new Error('Necesito el permiso Administrar roles.');
    }

    if (botMember.roles.highest.comparePositionTo(role) <= 0) {
        throw new Error('Mi rol debe estar por encima del rol de mute.');
    }

    const permissions = Object.fromEntries(
        DENIED_PERMISSIONS.map(name => [name, false])
    );

    let configured = 0;
    let failed = 0;

    for (const channel of guild.channels.cache.values()) {
        if (!channel.permissionOverwrites) continue;

        try {
            await channel.permissionOverwrites.edit(
                role,
                permissions,
                { reason: 'Configuración del rol de aislamiento IRONSHIELD' }
            );
            configured++;
        } catch (error) {
            failed++;
            console.error(
                `[MUTE ROLE] Error en ${channel.name}:`,
                error.message
            );
        }
    }

    updateGuildSettings(guild.id, settings => {
        settings.muteRoleId = role.id;
    });

    if (failed > 0) {
        console.warn(`[MUTE ROLE] ${configured} canales configurados y ${failed} fallidos.`);
    }

    return { configured, failed };
}

async function applyMute(member, moderator, duration, reason) {
    const settings = getGuildSettings(member.guild.id);
    const roleId = settings.muteRoleId;

    if (!roleId) throw new Error('Primero configurá el rol con fem muterole ID.');

    const role = member.guild.roles.cache.get(roleId);
    if (!role) throw new Error('El rol de mute ya no existe.');

    const botMember = member.guild.members.me;

    if (botMember.roles.highest.comparePositionTo(role) <= 0) {
        throw new Error('Mi rol debe estar por encima del rol de mute.');
    }

    if (member.roles.highest.comparePositionTo(botMember.roles.highest) >= 0) {
        throw new Error('No puedo asignar el rol a este usuario por su jerarquía.');
    }

    const expiresAt = duration ? Date.now() + duration : null;

    await member.roles.add(role, reason);

    updateGuildSettings(member.guild.id, current => {
        current.mutes[member.id] = {
            moderatorId: moderator.id,
            reason,
            startedAt: Date.now(),
            expiresAt,
            manual: false
        };
    });

    await sendMuteLog(
        member.guild,
        duration ? 'Mute temporal aplicado' : 'Mute permanente aplicado',
        `**Usuario:** ${member.user.tag}\n**ID:** ${member.id}\n**Moderador:** ${moderator.tag}\n**Motivo:** ${reason}\n**Duración:** ${duration ? `<t:${Math.floor(expiresAt / 1000)}:R>` : 'Permanente'}`
    );
}

async function removeMute(member, moderator, source = 'command') {
    const settings = getGuildSettings(member.guild.id);
    const roleId = settings.muteRoleId;
    const record = settings.mutes[member.id];

    if (!roleId || !member.roles.cache.has(roleId)) {
        throw new Error('Ese usuario no tiene el rol de mute.');
    }

    const key = `${member.guild.id}:${member.id}`;

    if (source === 'command') {
        expectedRoleRemovals.add(key);

        setTimeout(() => {
            expectedRoleRemovals.delete(key);
        }, 30000);
    }

    try {
        await member.roles.remove(roleId, 'Mute retirado');

        if (source === 'command') {
            updateGuildSettings(member.guild.id, current => {
                delete current.mutes[member.id];
            });

            await sendMuteLog(
                member.guild,
                'Unmute por comando',
                `**Usuario:** ${member.user.tag}\n**ID:** ${member.id}\n**Moderador:** ${moderator.tag}`,
                0x57F287
            );
        }
    } catch (error) {
        expectedRoleRemovals.delete(key);
        throw error;
    }

    return record;
}
async function checkExpiredMutes(client) {
    for (const guild of client.guilds.cache.values()) {
        const settings = getGuildSettings(guild.id);
        const now = Date.now();

        for (const [userId, mute] of Object.entries(settings.mutes)) {
            if (!mute.expiresAt || mute.expiresAt > now) continue;

            const member = await guild.members.fetch(userId).catch(() => null);

            updateGuildSettings(guild.id, current => {
                delete current.mutes[userId];
            });

            if (member && settings.muteRoleId && member.roles.cache.has(settings.muteRoleId)) {
                await member.roles.remove(settings.muteRoleId, 'Mute temporal vencido')
                    .catch(error => console.error('[MUTE EXPIRY]', error));
            }

            await sendMuteLog(
                guild,
                'Mute vencido',
                `El mute de <@${userId}> finalizó automáticamente.`,
                0x57F287
            );
        }
    }
}

async function onMemberUpdate(oldMember, newMember) {
    const key = `${newMember.guild.id}:${newMember.id}`;

    if (expectedRoleRemovals.has(key)) {
        expectedRoleRemovals.delete(key);
        return;
    }
    const settings = getGuildSettings(newMember.guild.id);
    const roleId = settings.muteRoleId;

    if (!roleId) return;

    const hadRole = oldMember.roles.cache.has(roleId);
    const hasRole = newMember.roles.cache.has(roleId);

    if (!hadRole || hasRole) return;

    const record = settings.mutes[newMember.id];

    if (!record) return;

    updateGuildSettings(newMember.guild.id, current => {
        delete current.mutes[newMember.id];
    });

    let executor = null;

    try {
        const logs = await newMember.guild.fetchAuditLogs({
            type: AuditLogEvent.MemberRoleUpdate,
            limit: 8
        });

        const entry = logs.entries.find(item =>
            item.target?.id === newMember.id &&
            Date.now() - item.createdTimestamp < 15000 &&
            item.changes?.some(change =>
                change.key === '$remove' &&
                change.new?.some(role => role.id === roleId)
            )
        );

        executor = entry?.executor || null;
    } catch (error) {
        console.error('[MANUAL UNMUTE AUDIT]', error);
    }

    await sendMuteLog(
        newMember.guild,
        'Unmute manual detectado',
        `**Usuario:** ${newMember.user.tag}\n**ID:** ${newMember.id}\n**Responsable:** ${executor ? `${executor.tag} (${executor.id})` : 'No identificado'}\n**Nota:** El rol fue retirado fuera del comando fem unmute.`,
        0xF1C40F
    );
}

function start(client) {
    if (client.muteExpiryTimer) return;

    client.muteExpiryTimer = setInterval(() => {
        checkExpiredMutes(client).catch(error =>
            console.error('[MUTE EXPIRY CHECK]', error)
        );
    }, 15000);

    // Aplicar restricciones a canales creados posteriormente
    client.on('channelCreate', async channel => {
        if (!channel.guild) return;

        const settings = getGuildSettings(channel.guild.id);
        if (!settings.muteRoleId) return;

        const role = channel.guild.roles.cache.get(settings.muteRoleId);
        if (!role || !channel.permissionOverwrites) return;

        const permissions = Object.fromEntries(
            DENIED_PERMISSIONS.map(name => [name, false])
        );

        try {
            await channel.permissionOverwrites.edit(
                role,
                permissions,
                { reason: 'IRONSHIELD: protección del rol de aislamiento' }
            );

            console.log(`[MUTE] Restricciones aplicadas en ${channel.name}`);
        } catch (error) {
            console.error(`[MUTE CHANNEL ERROR] ${channel.name}:`, error);
        }
    });

    checkExpiredMutes(client).catch(console.error);
}
module.exports = {
    getGuildSettings,
    parseMuteDuration,
    configureMuteRole,
    applyMute,
    removeMute,
    onMemberUpdate,
    start
};

