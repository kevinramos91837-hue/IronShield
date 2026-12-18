
const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const categories = {
    'MODERACIÓN': [
        'ban', 'kick', 'unban', 'timeout', 'untimeout',
        'warn', 'warnings', 'unwarn', 'purge',
        'mute', 'unmute', 'muterole'
    ],
    'ADMINISTRACIÓN': [
        'lock', 'unlock', 'slowmode', 'nick',
        'role', 'announce', 'embed', 'backup',
        'maintenance', 'poll', 'say'
    ],
    'SEGURIDAD': [
        'antispam', 'antilink', 'antiraid', 'antibot',
        'securitylogs'
    ],
    'INFORMACIÓN': [
        'userinfo', 'serverinfo', 'botinfo', 'avatar',
        'roleinfo', 'channelinfo', 'modstats', 'stafflist',
        'help', 'ping'
    ]
};

function getPages(client) {
    const commands = [...client.commands.values()];
    const used = new Set();

    const pages = [];

    for (const [category, names] of Object.entries(categories)) {
        const found = commands.filter(command =>
            names.includes(command.name)
        );

        found.forEach(command => used.add(command.name));

        if (found.length) {
            pages.push({
                title: category,
                description: found.map(command =>
                    `**\`fem ${command.name}\`** — ${command.description || 'Comando disponible.'}`
                ).join('\n\n')
            });
        }
    }

    const others = commands.filter(command => !used.has(command.name));

    if (others.length) {
        pages.push({
            title: 'OTROS COMANDOS',
            description: others.map(command =>
                `**\`fem ${command.name}\`** — ${command.description || 'Comando disponible.'}`
            ).join('\n\n')
        });
    }

    return pages;
}

function createEmbed(client, pages, pageIndex) {
    const page = pages[pageIndex];

    return new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle('IRONSHIELD SECURITY PANEL')
        .setDescription(`## ${page.title}\n\n${page.description}`)
        .setThumbnail(client.user.displayAvatarURL({ size: 256 }))
        .setFooter({
            text: `IRONSHIELD • Página ${pageIndex + 1}/${pages.length}`,
            iconURL: client.user.displayAvatarURL()
        })
        .setTimestamp();
}

function createButtons(pageIndex, totalPages) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('help_previous')
            .setLabel('◀')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(pageIndex === 0),

        new ButtonBuilder()
            .setCustomId('help_page')
            .setLabel(`${pageIndex + 1} / ${totalPages}`)
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(true),

        new ButtonBuilder()
            .setCustomId('help_next')
            .setLabel('▶')
            .setStyle(ButtonStyle.Primary)
            .setDisabled(pageIndex === totalPages - 1)
    );
}

module.exports = {
    name: 'help',
    description: 'Muestra todos los comandos de IRONSHIELD.',

    async execute(message) {
        const pages = getPages(message.client);

        if (!pages.length) {
            return message.reply('No hay comandos cargados.');
        }

        let currentPage = 0;

        const sentMessage = await message.reply({
            embeds: [createEmbed(message.client, pages, currentPage)],
            components: [createButtons(currentPage, pages.length)],
            allowedMentions: { repliedUser: false }
        });

        const collector = sentMessage.createMessageComponentCollector({
            time: 120000
        });

        collector.on('collect', async interaction => {
            if (interaction.user.id !== message.author.id) {
                return interaction.reply({
                    content: 'Este menú pertenece a otra persona.',
                    ephemeral: true
                });
            }

            if (interaction.customId === 'help_previous') {
                currentPage = Math.max(0, currentPage - 1);
            }

            if (interaction.customId === 'help_next') {
                currentPage = Math.min(pages.length - 1, currentPage + 1);
            }

            await interaction.update({
                embeds: [createEmbed(message.client, pages, currentPage)],
                components: [createButtons(currentPage, pages.length)]
            });
        });

        collector.on('end', async () => {
            await sentMessage.edit({ components: [] }).catch(() => {});
        });
    }
};

