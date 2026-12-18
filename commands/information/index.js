const { EmbedBuilder, PermissionFlagsBits, AuditLogEvent } = require('discord.js');

module.exports = [
    {
        name: 'userinfo',
        async execute(message) {
            const member = message.mentions.members.first() || message.member;
            const user = member.user;

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle('Información del usuario')
                .setThumbnail(user.displayAvatarURL({ size: 512 }))
                .addFields(
                    { name: 'Usuario', value: `${user.tag}`, inline: true },
                    { name: 'ID', value: user.id, inline: true },
                    { name: 'Apodo', value: member.nickname || 'Ninguno', inline: true },
                    { name: 'Cuenta creada', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:F>` },
                    { name: 'Ingreso al servidor', value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:F>` : 'Desconocido' },
                    { name: 'Roles', value: member.roles.cache.filter(r => r.id !== message.guild.id).map(r => r.toString()).join(', ').slice(0, 1000) || 'Ninguno' }
                )
                .setTimestamp();

            return message.reply({ embeds: [embed] });
        }
    },
    {
        name: 'serverinfo',
        async execute(message) {
            const guild = message.guild;
            

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle(`Información de ${guild.name}`)
                .setThumbnail(guild.iconURL({ size: 512 }))
                .addFields(
                    { name: 'ID', value: guild.id, inline: true },
                    { name: 'Propietario', value: `<@${guild.ownerId}>`, inline: true },
                    { name: 'Miembros', value: `${guild.memberCount}`, inline: true },
                    { name: 'Canales', value: `${guild.channels.cache.size}`, inline: true },
                    { name: 'Roles', value: `${guild.roles.cache.size}`, inline: true },
                    { name: 'Creado', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>`, inline: true }
                )
                .setTimestamp();

            return message.reply({ embeds: [embed] });
        }
    },
{
    name: 'botinfo',
    async execute(message, args, client) {
        const uptime = client.uptime || 0;
        const totalSeconds = Math.floor(uptime / 1000);

        const days = Math.floor(totalSeconds / 86400);
        const hours = Math.floor((totalSeconds % 86400) / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('IRONSHIELD')
            .setThumbnail(client.user.displayAvatarURL())
            .setDescription('Sistema administrativo y de seguridad para Discord.')
            .addFields(
                {
                    name: 'Desarrollado por',
                    value: 'Equipo de Seguridad de KevinHo3.0',
                    inline: false
                },
                {
                    name: 'Usuario',
                    value: client.user.tag,
                    inline: true
                },
                {
                    name: 'Servidores',
                    value: `${client.guilds.cache.size}`,
                    inline: true
                },
                {
                    name: 'Usuarios en caché',
                    value: `${client.users.cache.size}`,
                    inline: true
                },
                {
                    name: 'Discord.js',
                    value: `v${require('discord.js').version}`,
                    inline: true
                },
                {
                    name: 'Node.js',
                    value: process.version,
                    inline: true
                },
                {
                    name: 'Tiempo activo',
                    value: `${days}d ${hours}h ${minutes}m ${seconds}s`,
                    inline: false
                },
                {
                    name: 'Términos y condiciones',
                    value: '[Consultar términos de servicio](https://kevinramos91837-hue.github.io/IronShield/)',
                    inline: true
                },
                {
                    name: 'Política de privacidad',
                    value: '[Consultar política de privacidad](https://kevinramos91837-hue.github.io/IronShield/privacy.html)',
                    inline: true
                }
            )
            .setTimestamp();

        return message.reply({ embeds: [embed] });
    }
},    {
        name: 'avatar',
        async execute(message) {
            const user = message.mentions.users.first() || message.author;
            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle(`Avatar de ${user.tag}`)
                .setImage(user.displayAvatarURL({ size: 1024 }))
                .setDescription(`[Abrir imagen](${user.displayAvatarURL({ size: 1024 })})`);

            return message.reply({ embeds: [embed] });
        }
    },
    {
        name: 'roleinfo',
        async execute(message, args) {
            const role = message.mentions.roles.first() ||
                message.guild.roles.cache.get(args[0]?.replace(/[<@&>]/g, ''));

            if (!role) return message.reply('Uso: fem roleinfo @rol');

            const embed = new EmbedBuilder()
                .setColor(role.color || 0x5865F2)
                .setTitle(`Información del rol: ${role.name}`)
                .addFields(
                    { name: 'ID', value: role.id, inline: true },
                    { name: 'Color', value: role.hexColor, inline: true },
                    { name: 'Miembros', value: `${role.members.size}`, inline: true },
                    { name: 'Posición', value: `${role.position}`, inline: true },
                    { name: 'Mencionable', value: role.mentionable ? 'Sí' : 'No', inline: true },
                    { name: 'Gestionado', value: role.managed ? 'Sí' : 'No', inline: true }
                )
                .setTimestamp();

            return message.reply({ embeds: [embed] });
        }
    },
    {
        name: 'channelinfo',
        async execute(message, args) {
            const channel = message.mentions.channels.first() ||
                message.guild.channels.cache.get(args[0]?.replace(/[<#>]/g, '')) ||
                message.channel;

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle(`Información del canal: ${channel.name}`)
                .addFields(
                    { name: 'ID', value: channel.id, inline: true },
                    { name: 'Tipo', value: `${channel.type}`, inline: true },
                    { name: 'Creado', value: `<t:${Math.floor(channel.createdTimestamp / 1000)}:D>`, inline: true },
                    { name: 'Categoría', value: channel.parent?.name || 'Ninguna', inline: true }
                )
                .setTimestamp();

            return message.reply({ embeds: [embed] });
        }
    },
    {
        name: 'modstats',
        async execute(message) {
            if (!message.guild.members.me.permissions.has(PermissionFlagsBits.ViewAuditLog))
                return message.reply('Necesito el permiso Ver registro de auditoría.');

            const logs = await message.guild.fetchAuditLogs({ limit: 100 });
            const entries = [...logs.entries.values()].filter(e =>
                Date.now() - e.createdTimestamp < 7 * 24 * 60 * 60 * 1000
            );

            const counts = {
                bans: entries.filter(e => e.action === AuditLogEvent.MemberBanAdd).length,
                kicks: entries.filter(e => e.action === AuditLogEvent.MemberKick).length,
                roles: entries.filter(e => [
                    AuditLogEvent.MemberRoleUpdate,
                    AuditLogEvent.RoleCreate,
                    AuditLogEvent.RoleDelete
                ].includes(e.action)).length,
                channels: entries.filter(e => [
                    AuditLogEvent.ChannelCreate,
                    AuditLogEvent.ChannelDelete,
                    AuditLogEvent.ChannelUpdate
                ].includes(e.action)).length
            };

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle('Estadísticas de moderación')
                .setDescription('Actividad registrada en los últimos 7 días (hasta 100 entradas recientes).')
                .addFields(
                    { name: 'Baneos', value: `${counts.bans}`, inline: true },
                    { name: 'Expulsiones', value: `${counts.kicks}`, inline: true },
                    { name: 'Cambios de roles', value: `${counts.roles}`, inline: true },
                    { name: 'Cambios de canales', value: `${counts.channels}`, inline: true }
                )
                .setTimestamp();

            return message.reply({ embeds: [embed] });
        }
    },
    {
        name: 'stafflist',
        async execute(message) {
            await message.guild.members.fetch();

            const staff = message.guild.members.cache.filter(member =>
                member.permissions.has(PermissionFlagsBits.Administrator) ||
                member.permissions.has(PermissionFlagsBits.ManageGuild) ||
                member.permissions.has(PermissionFlagsBits.ManageMessages)
            );

            const list = staff.map(member =>
                `${member.user.tag} — ${member.permissions.has(PermissionFlagsBits.Administrator) ? 'Administrador' : member.permissions.has(PermissionFlagsBits.ManageGuild) ? 'Gestionar servidor' : 'Gestionar mensajes'}`
            );

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle('Equipo administrativo')
                .setDescription(list.join('\n').slice(0, 4000) || 'No se encontraron miembros.')
                .setFooter({ text: `Total: ${staff.size}` });

            return message.reply({ embeds: [embed] });
        }
    }
];
