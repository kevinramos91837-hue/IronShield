
const { PermissionFlagsBits } = require('discord.js');

const commands = [
    {
        name: 'lock',
        async execute(message) {
            if (!message.member.permissions.has(PermissionFlagsBits.ManageChannels))
                return message.reply('No tienes permiso para administrar canales.');

            const channel = message.channel;
            const everyone = message.guild.roles.everyone;

            await channel.permissionOverwrites.edit(everyone, {
                SendMessages: false
            });

            return message.reply(`Canal ${channel} bloqueado correctamente.`);
        }
    },

    {
        name: 'unlock',
        async execute(message) {
            if (!message.member.permissions.has(PermissionFlagsBits.ManageChannels))
                return message.reply('No tienes permiso para administrar canales.');

            const channel = message.channel;
            const everyone = message.guild.roles.everyone;

            await channel.permissionOverwrites.edit(everyone, {
                SendMessages: null
            });

            return message.reply(`Canal ${channel} desbloqueado correctamente.`);
        }
    },

    {
        name: 'slowmode',
        async execute(message, args) {
            if (!message.member.permissions.has(PermissionFlagsBits.ManageChannels))
                return message.reply('No tienes permiso para administrar canales.');

            const seconds = Number(args[0]);

            if (!Number.isInteger(seconds) || seconds < 0 || seconds > 21600)
                return message.reply('Uso: fem slowmode 10. Máximo: 21600 segundos.');

            await message.channel.setRateLimitPerUser(seconds);

            return message.reply(`Modo lento configurado en ${seconds} segundos.`);
        }
    },

    {
        name: 'nick',
        async execute(message, args) {
            if (!message.member.permissions.has(PermissionFlagsBits.ManageNicknames))
                return message.reply('No tienes permiso para cambiar apodos.');

            const target = message.mentions.members.first();
            const nickname = args.slice(1).join(' ');

            if (!target || !nickname)
                return message.reply('Uso: fem nick @usuario NuevoApodo');

            if (target.id === message.guild.ownerId)
                return message.reply('No puedes cambiar el apodo del propietario.');

            if (
                message.author.id !== message.guild.ownerId &&
                message.member.roles.highest.comparePositionTo(target.roles.highest) <= 0
            ) return message.reply('Tu rol debe estar por encima del usuario.');

            if (message.guild.members.me.roles.highest.comparePositionTo(target.roles.highest) <= 0)
                return message.reply('Mi rol debe estar por encima del usuario.');

            await target.setNickname(nickname);

            return message.reply(`Apodo de ${target.user.tag} actualizado.`);
        }
    },

    {
        name: 'role',
        async execute(message, args) {
            if (!message.member.permissions.has(PermissionFlagsBits.ManageRoles))
                return message.reply('No tienes permiso para administrar roles.');

            const action = args[0]?.toLowerCase();
            const target = message.mentions.members.first();
            const roleId = args[2]?.replace(/[<@&>]/g, '');
            const role = message.guild.roles.cache.get(roleId);

            if (!['add', 'remove'].includes(action) || !target || !role)
                return message.reply('Uso: fem role add @usuario @rol o fem role remove @usuario @rol');

            if (role.id === message.guild.id)
                return message.reply('No puedes administrar el rol @everyone.');

            if (role.managed)
                return message.reply('No puedes administrar un rol gestionado por una integración.');

            if (
                message.author.id !== message.guild.ownerId &&
                message.member.roles.highest.comparePositionTo(role) <= 0
            ) return message.reply('Tu rol debe estar por encima del rol indicado.');

            if (message.guild.members.me.roles.highest.comparePositionTo(role) <= 0)
                return message.reply('Mi rol debe estar por encima del rol indicado.');

            if (action === 'add') {
                await target.roles.add(role);
                return message.reply(`Rol ${role.name} añadido a ${target.user.tag}.`);
            }

            await target.roles.remove(role);
            return message.reply(`Rol ${role.name} retirado de ${target.user.tag}.`);
        }
    },

    {
        name: 'announce',
        async execute(message, args) {
            if (!message.member.permissions.has(PermissionFlagsBits.ManageMessages))
                return message.reply('No tienes permiso para publicar anuncios.');

            const text = args.join(' ');

            if (!text)
                return message.reply('Uso: fem announce Tu anuncio aquí.');

            const { createEmbed } = require('../../handlers/embedBuilder');

            const embed = createEmbed(
                message.client,
                text,
                'info',
                'ANUNCIO OFICIAL'
            );

            await message.channel.send({
                embeds: [embed],
                allowedMentions: { parse: [] }
            });

            return message.reply('Anuncio publicado correctamente.');
        }
    }
];

module.exports = commands;

