const { EmbedBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');

const backupDir = path.join(__dirname, '../../database/backups');
const maintenanceFile = path.join(__dirname, '../../database/maintenance.json');

module.exports = [
    {
        name: 'embed',
        async execute(message, args) {
            const text = args.join(' ');
            const parts = text.split('|').map(p => p.trim());

            if (parts.length < 2 || !parts[0] || !parts[1]) {
                return message.reply('Uso: fem embed Título | Descripción');
            }

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle(parts[0].slice(0, 256))
                .setDescription(parts[1].slice(0, 4000))
                .setTimestamp();

            return message.channel.send({ embeds: [embed] });
        }
    },
    {
        name: 'backup',
        async execute(message, args) {
            const action = args[0]?.toLowerCase();

            if (action === 'create') {
                await message.guild.roles.fetch();
                await message.guild.channels.fetch();

                const data = {
                    guildId: message.guild.id,
                    guildName: message.guild.name,
                    createdAt: new Date().toISOString(),
                    roles: message.guild.roles.cache.map(role => ({
                        id: role.id,
                        name: role.name,
                        color: role.color,
                        hoist: role.hoist,
                        mentionable: role.mentionable,
                        permissions: role.permissions.bitfield.toString(),
                        position: role.position
                    })),
                    channels: message.guild.channels.cache.map(channel => ({
                        id: channel.id,
                        name: channel.name,
                        type: channel.type,
                        parentId: channel.parentId,
                        position: channel.position,
                        topic: channel.topic || null,
                        nsfw: channel.nsfw || false,
                        rateLimitPerUser: channel.rateLimitPerUser || 0
                    }))
                };

                fs.mkdirSync(backupDir, { recursive: true });

                const filename = `${message.guild.id}-${Date.now()}.json`;
                fs.writeFileSync(
                    path.join(backupDir, filename),
                    JSON.stringify(data, null, 2)
                );

                return message.reply(`Backup creado: \`${filename}\``);
            }

            if (action === 'list') {
                if (!fs.existsSync(backupDir)) {
                    return message.reply('Todavía no hay backups.');
                }

                const files = fs.readdirSync(backupDir)
                    .filter(file => file.endsWith('.json') && file.startsWith(message.guild.id));

                return message.reply(
                    files.length
                        ? `Backups disponibles:\n${files.map(file => `• ${file}`).join('\n')}`
                        : 'No hay backups para este servidor.'
                );
            }

            return message.reply('Uso: fem backup create / fem backup list');
        }
    },
    {
        name: 'maintenance',
        async execute(message, args) {
            const action = args[0]?.toLowerCase();

            let data = {};

            if (fs.existsSync(maintenanceFile)) {
                data = JSON.parse(fs.readFileSync(maintenanceFile, 'utf8'));
            }

            if (action === 'on') {
                data[message.guild.id] = true;
            } else if (action === 'off') {
                data[message.guild.id] = false;
            } else if (action === 'status') {
                return message.reply(
                    data[message.guild.id]
                        ? 'El modo mantenimiento está activado.'
                        : 'El modo mantenimiento está desactivado.'
                );
            } else {
                return message.reply('Uso: fem maintenance on / off / status');
            }

            fs.mkdirSync(path.dirname(maintenanceFile), { recursive: true });
            fs.writeFileSync(maintenanceFile, JSON.stringify(data, null, 2));

            return message.reply(
                action === 'on'
                    ? 'Modo mantenimiento activado.'
                    : 'Modo mantenimiento desactivado.'
            );
        }
    },
    {
        name: 'poll',
        async execute(message, args) {
            const parts = args.join(' ').split('|').map(p => p.trim());
            const question = parts.shift();
            const options = parts.filter(Boolean);

            const emojis = [
                '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣',
                '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'
            ];

            if (!question || options.length < 2 || options.length > 10) {
                return message.reply(
                    'Uso: fem poll Pregunta | Opción 1 | Opción 2 (hasta 10 opciones)'
                );
            }

            const description = options
                .map((option, index) => `${emojis[index]} ${option}`)
                .join('\n\n');

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle(question.slice(0, 256))
                .setDescription(description)
                .setFooter({ text: `Encuesta de ${message.author.tag}` })
                .setTimestamp();

            const poll = await message.channel.send({ embeds: [embed] });

            for (let i = 0; i < options.length; i++) {
                await poll.react(emojis[i]);
            }

            return;
        }
    },
    {
        name: 'say',
        async execute(message, args) {
            const text = args.join(' ').trim();

            if (!text) {
                return message.reply('Uso: fem say mensaje');
            }

            await message.channel.send({
                content: text.slice(0, 2000),
                allowedMentions: { parse: [] }
            });

            try {
                await message.delete();
            } catch {}

            return;
        }
    }
];
