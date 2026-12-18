
const security = require('../../handlers/security');
const { PermissionFlagsBits, EmbedBuilder } = require('discord.js');

function createResponse(message, title, description, color = 0x5865F2) {
    const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle(title)
        .setDescription(description)
        .setTimestamp();

    if (message.client.user) {
        embed.setThumbnail(message.client.user.displayAvatarURL());
        embed.setFooter({
            text: 'ADMIN BOT • Security System',
            iconURL: message.client.user.displayAvatarURL()
        });
    }

    return message.reply({
        embeds: [embed],
        allowedMentions: { repliedUser: false }
    });
}

function hasPermission(message) {
    return message.member.permissions.has(
        PermissionFlagsBits.Administrator
    );
}

const toggleCommands = [
    {
        name: 'antispam',
        setting: 'antispam',
        description: 'Sistema anti-spam'
    },
    {
        name: 'antilink',
        setting: 'antilink',
        description: 'Sistema anti-enlaces'
    },
    {
        name: 'antiraid',
        setting: 'antiraid',
        description: 'Sistema anti-raid'
    },
    {
        name: 'antibot',
        setting: 'antibot',
        description: 'Sistema anti-bot'
    }
];

const commands = toggleCommands.map(item => ({
    name: item.name,
    description: item.description,

    async execute(message, args) {
        if (!hasPermission(message)) {
            return createResponse(
                message,
                'Acceso denegado',
                'Necesitás el permiso de Administrador.',
                0xED4245
            );
        }

        const option = args[0]?.toLowerCase();

        if (!['on', 'off'].includes(option)) {
            return createResponse(
                message,
                'Configuración',
                `Usá: \`fem ${item.name} on\` o \`fem ${item.name} off\``
            );
        }

        const settings = security.getSettings(message.guild.id);
        settings[item.setting] = option === 'on';

        security.saveGuildSettings(message.guild.id, settings);

        return createResponse(
            message,
            'Seguridad actualizada',
            `**${item.description}:** ${option === 'on' ? 'Activado' : 'Desactivado'}`,
            option === 'on' ? 0x57F287 : 0xED4245
        );
    }
}));

commands.push({
    name: 'securitylogs',
    description: 'Configura el canal de registros de seguridad',

    async execute(message, args) {
        if (!hasPermission(message)) {
            return createResponse(
                message,
                'Acceso denegado',
                'Necesitás el permiso de Administrador.',
                0xED4245
            );
        }

        const channel = message.mentions.channels.first();

        if (!channel || !channel.isTextBased()) {
            return createResponse(
                message,
                'Canal incorrecto',
                'Usá: `fem securitylogs #canal`',
                0xED4245
            );
        }

        const settings = security.getSettings(message.guild.id);
        settings.logChannel = channel.id;

        security.saveGuildSettings(message.guild.id, settings);

        return createResponse(
            message,
            'Registros configurados',
            `Los registros de seguridad se enviarán a ${channel}.`,
            0x57F287
        );
    }
});

module.exports = commands;

