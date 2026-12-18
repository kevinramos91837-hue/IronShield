
const {
    PermissionFlagsBits
} = require('discord.js');

const {
    getWarnings,
    saveWarnings,
    parseDuration
} = require('../../handlers/utils');

function getTarget(message, args) {
    const member = message.mentions.members.first();
    if (!member) return null;
    return member;
}

function canModerate(message, target) {
    const bot = message.guild.members.me;

    if (!target) return 'No se encontró al usuario.';
    if (target.id === message.author.id) return 'No puedes moderarte a ti mismo.';
    if (target.id === message.guild.ownerId) return 'No puedes moderar al propietario.';
    if (target.id === bot.id) return 'No puedes moderar al bot.';

    if (
        message.author.id !== message.guild.ownerId &&
        message.member.roles.highest.comparePositionTo(target.roles.highest) <= 0
    ) {
        return 'Tu rol debe estar por encima del usuario.';
    }

    if (bot.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
        return 'Mi rol debe estar por encima del usuario.';
    }

    return null;
}

function botHas(message, permission) {
    return message.guild.members.me.permissions.has(permission);
}

const commands = [

    {
        name: 'ban',
        async execute(message, args) {
            const target = getTarget(message, args);
            const reason = args.slice(1).join(' ') || 'Sin motivo especificado';

            const error = canModerate(message, target);
            if (error) return message.reply(error);

            if (!botHas(message, PermissionFlagsBits.BanMembers))
                return message.reply('No tengo permiso para banear.');

            await target.ban({ reason });
            return message.reply(`Usuario ${target.user.tag} baneado. Motivo: ${reason}`);
        }
    },

    {
        name: 'kick',
        async execute(message, args) {
            const target = getTarget(message, args);
            const reason = args.slice(1).join(' ') || 'Sin motivo especificado';

            const error = canModerate(message, target);
            if (error) return message.reply(error);

            if (!botHas(message, PermissionFlagsBits.KickMembers))
                return message.reply('No tengo permiso para expulsar.');

            await target.kick(reason);
            return message.reply(`Usuario expulsado. Motivo: ${reason}`);
        }
    },

    {
        name: 'unban',
        async execute(message, args) {
            const id = args[0];

            if (!id || !/^\d{17,20}$/.test(id))
                return message.reply('Uso: fem unban ID');

            if (!botHas(message, PermissionFlagsBits.BanMembers))
                return message.reply('No tengo permiso para retirar baneos.');

            const ban = await message.guild.bans.fetch(id).catch(() => null);
            if (!ban) return message.reply('Ese usuario no está baneado.');

            await message.guild.members.unban(id);
            return message.reply(`Se retiró el baneo de ${ban.user.tag}.`);
        }
    },

    {
        name: 'timeout',
        async execute(message, args) {
            const target = getTarget(message, args);
            const duration = parseDuration(args[1]);
            const reason = args.slice(2).join(' ') || 'Sin motivo especificado';

            const error = canModerate(message, target);
            if (error) return message.reply(error);

            if (!duration)
                return message.reply('Uso: fem timeout @usuario 10m motivo. Máximo: 28 días.');

            if (!botHas(message, PermissionFlagsBits.ModerateMembers))
                return message.reply('No tengo permiso para aplicar timeout.');

            await target.timeout(duration, reason);
            return message.reply(`${target.user.tag} recibió timeout durante ${args[1]}.`);
        }
    },

    {
        name: 'untimeout',
        async execute(message, args) {
            const target = getTarget(message, args);
            const error = canModerate(message, target);
            if (error) return message.reply(error);

            if (!botHas(message, PermissionFlagsBits.ModerateMembers))
                return message.reply('No tengo permiso para retirar timeouts.');

            if (!target.isCommunicationDisabled())
                return message.reply('Ese usuario no tiene timeout.');

            await target.timeout(null);
            return message.reply(`Timeout retirado de ${target.user.tag}.`);
        }
    },

    {
        name: 'warn',
        async execute(message, args) {
            const target = getTarget(message, args);
            const reason = args.slice(1).join(' ') || 'Sin motivo especificado';

            const error = canModerate(message, target);
            if (error) return message.reply(error);

            const data = getWarnings();
            const key = `${message.guild.id}:${target.id}`;

            if (!data[key]) data[key] = [];

            const id = Date.now().toString(36);

            data[key].push({
                id,
                reason,
                moderator: message.author.id,
                date: new Date().toISOString()
            });

            saveWarnings(data);

            return message.reply(
                `Advertencia registrada para ${target.user.tag}. ID: ${id}. Motivo: ${reason}`
            );
        }
    },

    {
        name: 'warnings',
        async execute(message) {
            const target = getTarget(message, message.content.slice(4).trim().split(/\s+/).slice(1));
            if (!target) return message.reply('Uso: fem warnings @usuario');

            const data = getWarnings();
            const key = `${message.guild.id}:${target.id}`;
            const warnings = data[key] || [];

            if (!warnings.length)
                return message.reply('Este usuario no tiene advertencias.');

            const list = warnings.map(w =>
                `ID: ${w.id} | ${w.reason}`
            ).join('\n');

            return message.reply(`Advertencias de ${target.user.tag}:\n${list}`.slice(0, 1900));
        }
    },

    {
        name: 'unwarn',
        async execute(message, args) {
            const target = getTarget(message, args);
            const warningId = args[1];

            const error = canModerate(message, target);
            if (error) return message.reply(error);

            if (!warningId)
                return message.reply('Uso: fem unwarn @usuario ID');

            const data = getWarnings();
            const key = `${message.guild.id}:${target.id}`;
            const warnings = data[key] || [];

            const index = warnings.findIndex(w => w.id === warningId);

            if (index === -1)
                return message.reply('No se encontró esa advertencia.');

            warnings.splice(index, 1);
            data[key] = warnings;
            saveWarnings(data);

            return message.reply('Advertencia eliminada correctamente.');
        }
    },

    {
        name: 'purge',
        async execute(message, args) {
            const amount = Number(args[0]);

            if (!Number.isInteger(amount) || amount < 1 || amount > 100)
                return message.reply('Uso: fem purge 1-100');

            if (!botHas(message, PermissionFlagsBits.ManageMessages))
                return message.reply('No tengo permiso para eliminar mensajes.');

            const messages = await message.channel.bulkDelete(amount + 1, true);
            const response = await message.channel.send(
                `Se eliminaron ${Math.max(0, messages.size - 1)} mensajes.`
            );

            setTimeout(() => response.delete().catch(() => {}), 4000);
        }
    }

];

module.exports = commands;

