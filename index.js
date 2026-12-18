2-
require('dotenv').config();

const {
    Client,
    GatewayIntentBits,
    Partials,
    PermissionFlagsBits
} = require('discord.js');

const fs = require('fs');
const path = require('path');

const config = require('./config/config.json');
const security = require('./handlers/security');
const muteSystem = require('./handlers/muteSystem');
const auditLogs = require('./handlers/auditLogs');
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildInvites
    ],
    partials: [
        Partials.Message,
        Partials.Channel,
        Partials.User
    ]
});

// Colección de comandos
client.commands = new Map();

// Cargar comandos
const commandsPath = path.join(__dirname, 'commands');

function loadCommands(directory) {
    const files = fs.readdirSync(directory);

    for (const file of files) {
        const filePath = path.join(directory, file);

        if (fs.statSync(filePath).isDirectory()) {
            loadCommands(filePath);
            continue;
        }

        if (!file.endsWith('.js')) continue;

        const loaded = require(filePath);
        const commands = Array.isArray(loaded) ? loaded : [loaded];

        for (const command of commands) {
            if (!command.name || typeof command.execute !== 'function') {
                console.log(`[ERROR] Comando inválido: ${file}`);
                continue;
            }

            if (client.commands.has(command.name)) {
                console.log(`[ERROR] Comando duplicado: ${command.name}`);
                continue;
            }

            client.commands.set(command.name, command);
            console.log(`[COMANDO] ${command.name} cargado`);
        }
    }
}

loadCommands(commandsPath);
auditLogs.registerAuditLogs(client);
// Evento de conexión
client.once('ready', () => {
    console.log('------------------------------');
    console.log(`IRONSHIELD conectado: ${client.user.tag}`);
    console.log(`Prefijo: ${config.prefix}`);
    console.log('Sistema administrativo activo');
    console.log('Sistema de seguridad conectado');

    muteSystem.start(client);

    console.log('Sistema de mute conectado');
    console.log('------------------------------');
});
// Sistema de mensajes y seguridad
client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild) return;

    // Ejecutar sistemas de seguridad
    try {
        await security.onMessage(message);
    } catch (error) {
        console.error('[SECURITY MESSAGE ERROR]', error);
    }

    // Sistema de prefijos
    const prefix = config.prefix;

    if (!message.content.toLowerCase().startsWith(prefix.toLowerCase())) {
        return;
    }

    const args = message.content.slice(prefix.length).trim().split(/\s+/);
    const commandName = args.shift()?.toLowerCase();

    if (!commandName) return;

    // Convertir respuestas de texto en embeds
    const originalReply = message.reply.bind(message);

    message.reply = (content, options) => {
        if (typeof content === 'string') {
            const { createEmbed } = require('./handlers/embedBuilder');

            return originalReply({
                embeds: [
                    createEmbed(client, content, 'info')
                ],
                allowedMentions: {
                    repliedUser: false
                }
            });
        }

        return originalReply(content, options);
    };

    const command = client.commands.get(commandName);

    if (!command) return;

const adminOnly = [
    'embed',
    'backup',
    'maintenance',
    'poll',
    'say',
    'antispam',
    'antilink',
    'antiraid',
    'antibot',
    'securitylogs'
];

const commandPermissions = {
    ban: PermissionFlagsBits.BanMembers,
    kick: PermissionFlagsBits.KickMembers,
    unban: PermissionFlagsBits.BanMembers,
    timeout: PermissionFlagsBits.ModerateMembers,
    untimeout: PermissionFlagsBits.ModerateMembers,
    warn: PermissionFlagsBits.ModerateMembers,
    warnings: PermissionFlagsBits.ModerateMembers,
    unwarn: PermissionFlagsBits.ModerateMembers,
    purge: PermissionFlagsBits.ManageMessages,
    mute: PermissionFlagsBits.ManageRoles,
    unmute: PermissionFlagsBits.ManageRoles,
    muterole: PermissionFlagsBits.ManageRoles
};

if (adminOnly.includes(commandName)) {
    if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return message.reply('Necesitás permisos de Administrador para utilizar este comando.');
    }
}

const requiredPermission = commandPermissions[commandName];

if (requiredPermission && !message.member.permissions.has(requiredPermission)) {
    return message.reply('No tenés los permisos necesarios para utilizar este comando.');
}
    try {
        await command.execute(message, args, client);
    } catch (error) {
        console.error(`[ERROR] ${commandName}:`, error);

        await message.reply('Ocurrió un error al ejecutar este comando.')
            .catch(() => {});
    }
});

// Bienvenida automática cuando IRONSHIELD es agregado a un servidor
client.on('guildCreate', async guild => {
    try {
        const candidates = [];
        if (guild.systemChannel) candidates.push(guild.systemChannel);
        const general = guild.channels.cache
            .filter(channel => channel.type === 0 && channel.viewable && channel.isSendable())
            .sort((a, b) => a.position - b.position);
        for (const channel of general.values()) {
            if (!candidates.some(item => item.id === channel.id)) candidates.push(channel);
        }

        const welcomeChannel = candidates.find(channel => {
            const permissions = channel.permissionsFor(guild.members.me);
            return permissions?.has(PermissionFlagsBits.ViewChannel) &&
                permissions?.has(PermissionFlagsBits.SendMessages) &&
                permissions?.has(PermissionFlagsBits.EmbedLinks);
        });

        if (!welcomeChannel) {
            console.warn('[WELCOME] No encontré un canal donde pueda enviar el mensaje en ' + guild.name);
            return;
        }

        const { EmbedBuilder } = require('discord.js');
        const welcome = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('¡Gracias por traerme a este hermoso servidor!')
            .setDescription([
                'Soy **IRONSHIELD**, un bot de administración, moderación y seguridad para Discord.',
                '',
                'Puedo ayudarte a moderar el servidor, gestionar usuarios, proteger los chats y registrar eventos importantes.',
                '',
                '**Para comenzar:**',
                '• Usá `fem help` para ver los comandos y cómo utilizarlos.',
                '• Usá `fem botinfo` para conocer más sobre mí, mi información y mis enlaces legales.',
                '',
                '¡Gracias por confiar en IRONSHIELD!'
            ].join('\\n'))
            .setThumbnail(client.user.displayAvatarURL())
            .setFooter({ text: 'IRONSHIELD • Security System' })
            .setTimestamp();

        await welcomeChannel.send({ embeds: [welcome], allowedMentions: { parse: [] } });
        console.log('[WELCOME] Mensaje de bienvenida enviado a ' + guild.name + ' en #' + welcomeChannel.name);
    } catch (error) {
        console.error('[WELCOME ERROR]', error);
    }
});

// Sistema de entradas de miembros
client.on('guildMemberAdd', async member => {
    try {
        await security.onMemberAdd(member);
    } catch (error) {
        console.error('[SECURITY MEMBER ERROR]', error);
    }
});

// Detección de acciones administrativas sensibles para anti-nuke
client.on('guildAuditLogEntryCreate', async (entry, guild) => {
    try {
        await security.onAuditLogEntry(entry, guild);
    } catch (error) {
        console.error('[ANTI-NUKE AUDIT ERROR]', error);
    }
});

// Detección de cambios manuales del rol de mute
client.on('guildMemberUpdate', async (oldMember, newMember) => {
    try {
        await muteSystem.onMemberUpdate(oldMember, newMember);
    } catch (error) {
        console.error('[MUTE MEMBER UPDATE ERROR]', error);
    }
});

// Errores
client.on('error', console.error);

process.on('unhandledRejection', error => {
    console.error('Promesa rechazada:', error);
});

// Iniciar bot
if (!process.env.DISCORD_TOKEN) {
    console.error('Falta configurar DISCORD_TOKEN en el archivo .env');
    process.exit(1);
}

client.login(process.env.DISCORD_TOKEN);

