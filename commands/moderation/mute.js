
const {
    PermissionFlagsBits
} = require('discord.js');

const muteSystem = require('../../handlers/muteSystem');

function getTarget(message) {
    return message.mentions.members.first() || null;
}

function canModerate(message, target) {
    const bot = message.guild.members.me;

    if (!target) return 'No se encontró al usuario.';
    if (target.id === message.author.id) return 'No podés moderarte a vos mismo.';
    if (target.id === message.guild.ownerId) return 'No podés moderar al propietario.';
    if (target.id === bot.id) return 'No podés moderar al bot.';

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

module.exports = [
    {
        name: 'muterole',
        async execute(message, args) {
            const roleId = args[0]?.replace(/[<@&>]/g, '');
            const role = message.guild.roles.cache.get(roleId);

            if (!role) {
                return message.reply('Uso: fem muterole ID_DEL_ROL');
            }

            try {
                await muteSystem.configureMuteRole(message.guild, role);
                return message.reply(
                    `Rol de aislamiento configurado: **${role.name}**.\nSe aplicaron las restricciones en los canales existentes.`
                );
            } catch (error) {
                return message.reply(`No se pudo configurar el rol: ${error.message}`);
            }
        }
    },

    {
        name: 'mute',
        async execute(message, args) {
            const target = getTarget(message);
            const error = canModerate(message, target);

            if (error) return message.reply(error);

            if (!message.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
                return message.reply('No tengo permiso para administrar roles.');
            }

            const duration = muteSystem.parseMuteDuration(args[1]);
            const hasDuration = Boolean(duration);
            const reason = args.slice(hasDuration ? 2 : 1).join(' ') || 'Sin motivo especificado';

            if (args[1] && /^\d/.test(args[1]) && !hasDuration) {
                return message.reply('Duración inválida. Usá formatos como 5m, 1h o 1d. Máximo: 28d.');
            }

            try {
                await muteSystem.applyMute(
                    target,
                    message.author,
                    duration,
                    reason
                );

                return message.reply(
                    `**${target.user.tag}** recibió mute ${duration ? `por ${args[1]}` : 'permanente'}.\nMotivo: ${reason}`
                );
            } catch (error) {
                return message.reply(`No se pudo aplicar el mute: ${error.message}`);
            }
        }
    },

    {
        name: 'unmute',
        async execute(message) {
            const target = getTarget(message);
            const error = canModerate(message, target);

            if (error) return message.reply(error);

            if (!message.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
                return message.reply('No tengo permiso para administrar roles.');
            }

            try {
                await muteSystem.removeMute(target, message.author);
                return message.reply(`Se retiró el mute de **${target.user.tag}**.`);
            } catch (error) {
                return message.reply(error.message);
            }
        }
    }
];

