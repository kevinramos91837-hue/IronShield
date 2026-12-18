
const { EmbedBuilder } = require('discord.js');

const COLORS = {
    success: 0x57F287,
    error: 0xED4245,
    warning: 0xFEE75C,
    info: 0x5865F2,
    moderation: 0x9B59B6
};

function createEmbed(client, description, type = 'info', title = 'ADMIN SYSTEM') {
    const embed = new EmbedBuilder()
        .setColor(COLORS[type] || COLORS.info)
        .setTitle(title)
        .setDescription(description)
        .setTimestamp()
        .setFooter({
            text: 'ADMIN BOT • Sistema administrativo',
            iconURL: client.user.displayAvatarURL()
        });

    if (client.user) {
        embed.setThumbnail(client.user.displayAvatarURL({
            size: 256
        }));
    }

    return embed;
}

function replyEmbed(message, description, type = 'info', title = 'ADMIN SYSTEM') {
    const embed = createEmbed(message.client, description, type, title);

    return message.reply({
        embeds: [embed],
        allowedMentions: {
            repliedUser: false
        }
    });
}

module.exports = {
    createEmbed,
    replyEmbed,
    COLORS
};

