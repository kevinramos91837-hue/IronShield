const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const security = require('../../handlers/security');

function isAdmin(message) {
    return message.member.permissions.has(PermissionFlagsBits.Administrator);
}
function respond(message, title, description, color = 0x5865F2) {
    return message.reply({ embeds: [new EmbedBuilder().setColor(color).setTitle(title).setDescription(description).setTimestamp()], allowedMentions: { repliedUser: false } });
}
function getTarget(message, args) {
    return message.mentions.members.first() || message.guild.members.cache.get(args[0]?.replace(/[<@!>]/g, ''));
}

module.exports = [
    {
        name: 'report',
        async execute(message, args) {
            const settings = security.getSettings(message.guild.id);
            const channel = settings.reportChannel && message.guild.channels.cache.get(settings.reportChannel);
            if (!channel || !channel.isTextBased()) return message.reply('El sistema de reportes no está configurado. Un administrador debe usar fem reportsetup #canal.');
            const reason = args.join(' ').trim();
            if (!reason) return message.reply('Uso: fem report @usuario motivo o fem report motivo.');
            const target = getTarget(message, args);
            const description = [
                '**Reportado:** ' + (target ? target.user.tag + ' (' + target.id + ')' : 'No especificado'),
                '**Reportante:** ' + message.author.tag + ' (' + message.author.id + ')',
                '**Canal:** ' + message.channel,
                '**Motivo:** ' + reason.slice(0, 900)
            ].join('\n');
            await channel.send({ embeds: [new EmbedBuilder().setColor(0xFEE75C).setTitle('Nuevo reporte').setDescription(description).setTimestamp()] });
            return message.reply('Tu reporte fue enviado al equipo de moderación.');
        }
    },
    {
        name: 'reportsetup',
        async execute(message) {
            if (!isAdmin(message)) return message.reply('Necesitás permisos de Administrador.');
            const channel = message.mentions.channels.first();
            if (!channel || !channel.isTextBased()) return message.reply('Uso: fem reportsetup #canal.');
            const s = security.getSettings(message.guild.id);
            s.reportChannel = channel.id;
            security.saveGuildSettings(message.guild.id, s);
            return message.reply('Canal de reportes configurado: ' + channel);
        }
    },
    {
        name: 'voicekick',
        async execute(message, args) {
            if (!message.member.permissions.has(PermissionFlagsBits.MoveMembers)) return message.reply('Necesitás el permiso Mover miembros.');
            const member = getTarget(message, args);
            if (!member) return message.reply('Uso: fem voicekick @usuario.');
            if (!member.voice.channel) return message.reply('Ese usuario no está en un canal de voz.');
            if (member.id === message.guild.ownerId || (message.author.id !== message.guild.ownerId && member.roles.highest.comparePositionTo(message.member.roles.highest) >= 0)) return message.reply('No podés mover a ese usuario por su jerarquía de roles.');
            if (!message.guild.members.me.permissions.has(PermissionFlagsBits.MoveMembers)) return message.reply('No tengo el permiso Mover miembros.');
            await member.voice.disconnect('Expulsado del canal de voz por moderación.');
            return message.reply(member.user.tag + ' fue desconectado del canal de voz.');
        }
    },
    {
        name: 'security',
        async execute(message) {
            const s = security.getSettings(message.guild.id);
            const state = v => v ? 'Activado' : 'Desactivado';
            return respond(message, 'IRONSHIELD • Panel de seguridad', [
                'Anti-spam: ' + state(s.antispam),
                'Anti-enlaces: ' + state(s.antilink),
                'Anti-raid: ' + state(s.antiraid),
                'Anti-bots: ' + state(s.antibot),
                'Anti-menciones: ' + state(s.antimention),
                'Anti-nuke (alertas): ' + state(s.antinuke),
                'Canal de seguridad: ' + (s.logChannel ? '<#' + s.logChannel + '>' : 'No configurado'),
                'Canal de reportes: ' + (s.reportChannel ? '<#' + s.reportChannel + '>' : 'No configurado')
            ].join('\n'));
        }
    },
    {
        name: 'antimention',
        async execute(message, args) {
            if (!isAdmin(message)) return message.reply('Necesitás permisos de Administrador.');
            const option = args[0]?.toLowerCase();
            if (!['on', 'off'].includes(option)) return message.reply('Uso: fem antimention on/off.');
            const s = security.getSettings(message.guild.id);
            s.antimention = option === 'on';
            security.saveGuildSettings(message.guild.id, s);
            return respond(message, 'Anti-menciones actualizado', 'Sistema ' + (s.antimention ? 'activado' : 'desactivado') + '. Límite: 5 menciones por mensaje.', s.antimention ? 0x57F287 : 0xED4245);
        }
    },
    {
        name: 'antinuke',
        async execute(message, args) {
            if (!isAdmin(message)) return message.reply('Necesitás permisos de Administrador.');
            const option = args[0]?.toLowerCase();
            if (!['on', 'off'].includes(option)) return message.reply('Uso: fem antinuke on/off.');
            const s = security.getSettings(message.guild.id);
            s.antinuke = option === 'on';
            security.saveGuildSettings(message.guild.id, s);
            return respond(message, 'Anti-nuke actualizado', s.antinuke ? 'Detección y alertas activadas para acciones administrativas destructivas. No aplica sanciones automáticas.' : 'Detección y alertas desactivadas.', s.antinuke ? 0x57F287 : 0xED4245);
        }
    },
    {
        name: 'whitelist',
        async execute(message, args) {
            if (!isAdmin(message)) return message.reply('Necesitás permisos de Administrador.');
            const action = args[0]?.toLowerCase();
            const role = message.mentions.roles.first();
            const member = message.mentions.members.first();
            const id = role?.id || member?.id || (/^\d{17,20}$/.test(args[1] || '') ? args[1] : null);
            const s = security.getSettings(message.guild.id);
            s.whitelist ||= [];
            if (action === 'list') return respond(message, 'Lista blanca', s.whitelist.map(x => (x.type === 'role' ? 'Rol' : 'Usuario') + ': <@' + x.id + '>').join('\n') || 'No hay elementos autorizados.');
            if (!['add', 'remove'].includes(action) || !id) return message.reply('Uso: fem whitelist add/remove @usuario o @rol; fem whitelist list.');
            const type = role ? 'role' : 'user';
            const exists = s.whitelist.some(x => x.id === id && x.type === type);
            if (action === 'add' && !exists) s.whitelist.push({ id, type });
            if (action === 'remove' && exists) s.whitelist = s.whitelist.filter(x => !(x.id === id && x.type === type));
            security.saveGuildSettings(message.guild.id, s);
            return message.reply(action === 'add' ? 'Elemento agregado a la lista blanca.' : exists ? 'Elemento retirado de la lista blanca.' : 'Ese elemento no estaba en la lista blanca.');
        }
    },
    {
        name: 'securitycheck',
        async execute(message) {
            const me = message.guild.members.me;
            const checks = [
                ['Ver registro de auditoría', PermissionFlagsBits.ViewAuditLog],
                ['Gestionar mensajes', PermissionFlagsBits.ManageMessages],
                ['Expulsar miembros', PermissionFlagsBits.KickMembers],
                ['Moderar miembros', PermissionFlagsBits.ModerateMembers],
                ['Mover miembros', PermissionFlagsBits.MoveMembers],
                ['Gestionar roles', PermissionFlagsBits.ManageRoles],
                ['Gestionar canales', PermissionFlagsBits.ManageChannels]
            ];
            const lines = checks.map(([label, bit]) => (me.permissions.has(bit) ? 'OK ' : 'FALTA ') + label);
            const s = security.getSettings(message.guild.id);
            lines.push('', 'Canal de alertas: ' + (s.logChannel ? 'Configurado' : 'No configurado'), 'Canal de reportes: ' + (s.reportChannel ? 'Configurado' : 'No configurado'));
            return respond(message, 'Diagnóstico de seguridad', lines.join('\n'));
        }
    },
    {
        name: 'permissions',
        async execute(message, args) {
            const member = getTarget(message, args) || message.member;
            const permissions = member.permissions.toArray();
            return respond(message, 'Permisos de ' + member.user.tag, permissions.length ? permissions.map(p => '• ' + p).join('\n').slice(0, 3900) : 'Sin permisos especiales.');
        }
    }
];
