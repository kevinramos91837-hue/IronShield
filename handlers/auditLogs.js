const {
    EmbedBuilder,
    AuditLogEvent,
    Events
} = require('discord.js');

const security = require('./security');

const COLORS = {
    message: 0x5865F2,
    member: 0x57F287,
    channel: 0x3498DB,
    role: 0x9B59B6,
    moderation: 0xED4245,
    server: 0xF1C40F,
    voice: 0x1ABC9C
};

function short(value, max = 900) {
    if (value === null || value === undefined || value === '') {
        return 'Sin información disponible';
    }

    return String(value).slice(0, max);
}

async function sendLog(guild, title, description, color, fields = [], thumbnail = null) {
    try {
        const settings = security.getSettings(guild.id);
        if (!settings.logChannel) return;

        let channel = guild.channels.cache.get(settings.logChannel);
        if (!channel) {
            channel = await guild.channels.fetch(settings.logChannel).catch(error => {
                console.error('[IRONSHIELD AUDIT] No se pudo obtener el canal configurado:', error.code || error.message);
                return null;
            });
        }
        if (!channel || !channel.isTextBased() || !channel.isSendable()) {
            console.error('[IRONSHIELD AUDIT] El canal de registros no existe o no admite mensajes:', settings.logChannel);
            return;
        }

        const permissions = channel.permissionsFor(guild.members.me);
        if (!permissions?.has('ViewChannel') || !permissions?.has('SendMessages') || !permissions?.has('EmbedLinks')) {
            console.error('[IRONSHIELD AUDIT] Faltan permisos en el canal de registros: Ver canal, Enviar mensajes y Enlaces de inserción.');
            return;
        }

        const embed = new EmbedBuilder()
            .setColor(color)
            .setTitle(title)
            .setDescription(short(description, 4000))
            .addFields(fields.slice(0, 25))
            .setTimestamp()
            .setFooter({
                text: 'IRONSHIELD • Server Audit',
                iconURL: guild.client.user.displayAvatarURL()
            });

        if (thumbnail) embed.setThumbnail(thumbnail);

        await channel.send({
            embeds: [embed],
            allowedMentions: { parse: [] }
        });
    } catch (error) {
        console.error('[IRONSHIELD AUDIT]', error);
    }
}

async function findExecutor(guild, type, targetId) {
    try {
        if (!guild.available) return null;
        const me = guild.members.me;
        if (!me?.permissions.has('ViewAuditLog')) return null;

        const logs = await guild.fetchAuditLogs({ type, limit: 8 });
        const now = Date.now();

        return logs.entries.find(entry => {
            const targetMatches = !targetId || entry.target?.id === targetId;
            const recent = now - entry.createdTimestamp < 15000;
            return targetMatches && recent;
        }) || null;
    } catch (error) {
        console.error('[AUDIT FETCH ERROR]', error);
        return null;
    }
}

function actorField(entry) {
    return {
        name: 'Responsable',
        value: entry?.executor
            ? `${entry.executor.tag || entry.executor.username}\nID: ${entry.executor.id}`
            : 'No identificado',
        inline: true
    };
}

function userFields(user) {
    return [
        {
            name: 'Usuario',
            value: `${user.tag || user.username}\nID: ${user.id}`,
            inline: true
        }
    ];
}

function registerAuditLogs(client) {

    // 1. MENSAJES ELIMINADOS
    client.on(Events.MessageDelete, async message => {
        if (!message.guild) return;

        if (message.partial) {
            await message.fetch().catch(() => null);
        }

        const author = message.author;

        const entry = await findExecutor(
            message.guild,
            AuditLogEvent.MessageDelete,
            author?.id
        );

        await sendLog(
            message.guild,
            'Mensaje eliminado',
            `**Canal:** ${message.channel}\n**Contenido:**\n${short(message.content || 'No disponible')}`,
            COLORS.moderation,
            [
                {
                    name: 'Autor del mensaje',
                    value: author
                        ? `${author.tag || author.username}\nID: ${author.id}`
                        : 'Desconocido',
                    inline: true
                },
                {
                    name: 'Eliminado por',
                    value: entry?.executor
                        ? `${entry.executor.tag || entry.executor.username}\nID: ${entry.executor.id}`
                        : 'No identificado',
                    inline: true
                },
                {
                    name: 'Canal ID',
                    value: message.channelId || 'Desconocido',
                    inline: true
                }
            ]
        );
    });

    // ELIMINACIÓN MASIVA
    client.on(Events.MessageBulkDelete, async messages => {
        const first = messages.first();
        if (!first?.guild) return;

        await sendLog(
            first.guild,
            'Eliminación masiva de mensajes',
            `Se eliminaron **${messages.size} mensajes** en ${first.channel}.`,
            COLORS.moderation,
            [{
                name: 'Canal ID',
                value: first.channelId,
                inline: true
            }]
        );
    });

    // MENSAJES EDITADOS
    client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
        if (!newMessage.guild) return;

        if (oldMessage.partial) {
            await oldMessage.fetch().catch(() => null);
        }

        if (newMessage.partial) {
            await newMessage.fetch().catch(() => null);
        }

        if (oldMessage.content === newMessage.content) return;

        await sendLog(
            newMessage.guild,
            'Mensaje editado',
            `**Canal:** ${newMessage.channel}\n**Usuario:** ${newMessage.author?.tag || 'Desconocido'}\n**ID:** ${newMessage.author?.id || 'Desconocido'}`,
            COLORS.message,
            [
                {
                    name: 'Contenido anterior',
                    value: short(oldMessage.content),
                    inline: false
                },
                {
                    name: 'Contenido nuevo',
                    value: short(newMessage.content),
                    inline: false
                }
            ]
        );
    });

    // 2. MIEMBROS QUE ENTRAN
    client.on(Events.GuildMemberAdd, async member => {
        await sendLog(
            member.guild,
            'Nuevo miembro',
            `**${member.user.tag}** se unió al servidor.`,
            COLORS.member,
            [
                {
                    name: 'Nombre',
                    value: member.user.tag,
                    inline: true
                },
                {
                    name: 'ID',
                    value: member.id,
                    inline: true
                },
                {
                    name: 'Cuenta creada',
                    value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:F>`,
                    inline: false
                }
            ],
            member.user.displayAvatarURL({ size: 256 })
        );
    });

    // MIEMBROS QUE SALEN O SON EXPULSADOS
    client.on(Events.GuildMemberRemove, async member => {
        const entry = await findExecutor(
            member.guild,
            AuditLogEvent.MemberKick,
            member.id
        );

        await sendLog(
            member.guild,
            entry ? 'Miembro expulsado' : 'Miembro salió',
            `**${member.user?.tag || member.id}** abandonó el servidor.`,
            COLORS.moderation,
            [
                ...userFields(member.user || {
                    id: member.id,
                    username: 'Desconocido'
                }),
                actorField(entry)
            ],
            member.user?.displayAvatarURL({ size: 256 }) || null
        );
    });


    // 3. CAMBIOS DE APODO Y ROLES DE MIEMBROS
    client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
        if (oldMember.nickname !== newMember.nickname) {
            const entry = await findExecutor(
                newMember.guild,
                AuditLogEvent.MemberUpdate,
                newMember.id
            );

            await sendLog(
                newMember.guild,
                'Apodo modificado',
                `**Usuario:** ${newMember.user.tag}\n**Anterior:** ${oldMember.nickname || oldMember.user.username}\n**Nuevo:** ${newMember.nickname || newMember.user.username}`,
                COLORS.member,
                [actorField(entry)]
            );
        }

        const added = newMember.roles.cache.filter(
            role => !oldMember.roles.cache.has(role.id)
        );

        const removed = oldMember.roles.cache.filter(
            role => !newMember.roles.cache.has(role.id)
        );

        for (const role of added.values()) {
            const entry = await findExecutor(
                newMember.guild,
                AuditLogEvent.MemberRoleUpdate,
                newMember.id
            );

            await sendLog(
                newMember.guild,
                'Rol asignado',
                `**Usuario:** ${newMember.user.tag}\n**Rol:** ${role.name}\n**Rol ID:** ${role.id}`,
                COLORS.role,
                [actorField(entry)]
            );
        }

        for (const role of removed.values()) {
            const muteSettings = security.getSettings(newMember.guild.id);

            if (role.id === muteSettings.muteRoleId) continue;

            const entry = await findExecutor(
                newMember.guild,
                AuditLogEvent.MemberRoleUpdate,
                newMember.id
            );

            await sendLog(
                newMember.guild,
                'Rol retirado',
                `**Usuario:** ${newMember.user.tag}\n**Rol:** ${role.name}\n**Rol ID:** ${role.id}`,
                COLORS.role,
                [actorField(entry)]
            );
        }
    });

    // 4. CANALES CREADOS
    client.on(Events.ChannelCreate, async channel => {
        if (!channel.guild) return;

        const entry = await findExecutor(
            channel.guild,
            AuditLogEvent.ChannelCreate,
            channel.id
        );

        await sendLog(
            channel.guild,
            'Canal creado',
            `**Nombre:** ${channel.name}\n**ID:** ${channel.id}\n**Tipo:** ${channel.type}`,
            COLORS.channel,
            [actorField(entry)]
        );
    });

    // CANALES ELIMINADOS
    client.on(Events.ChannelDelete, async channel => {
        if (!channel.guild) return;

        const entry = await findExecutor(
            channel.guild,
            AuditLogEvent.ChannelDelete,
            channel.id
        );

        await sendLog(
            channel.guild,
            'Canal eliminado',
            `**Nombre:** ${channel.name}\n**ID:** ${channel.id}`,
            COLORS.moderation,
            [actorField(entry)]
        );
    });

    // CANALES EDITADOS Y PERMISOS
    client.on(Events.ChannelUpdate, async (oldChannel, newChannel) => {
        if (!newChannel.guild) return;

        const changes = [];

        if (oldChannel.name !== newChannel.name) {
            changes.push(`**Nombre:** ${oldChannel.name} → ${newChannel.name}`);
        }

        if (oldChannel.topic !== newChannel.topic) {
            changes.push(`**Tema anterior:** ${oldChannel.topic || 'Ninguno'}\n**Tema nuevo:** ${newChannel.topic || 'Ninguno'}`);
        }

        if (oldChannel.parentId !== newChannel.parentId) {
            changes.push('**Categoría modificada.**');
        }

        if (oldChannel.rateLimitPerUser !== newChannel.rateLimitPerUser) {
            changes.push(`**Modo lento:** ${oldChannel.rateLimitPerUser} → ${newChannel.rateLimitPerUser}`);
        }

        if (oldChannel.permissionOverwrites && newChannel.permissionOverwrites) {
            const oldPerms = oldChannel.permissionOverwrites.cache;
            const newPerms = newChannel.permissionOverwrites.cache;

            for (const overwrite of newPerms.values()) {
                const previous = oldPerms.get(overwrite.id);

                if (!previous) {
                    changes.push(`**Permiso creado para:** ${overwrite.id}`);
                } else if (
                    previous.allow.bitfield !== overwrite.allow.bitfield ||
                    previous.deny.bitfield !== overwrite.deny.bitfield
                ) {
                    changes.push(`**Permisos modificados para:** ${overwrite.id}`);
                }
            }

            for (const previous of oldPerms.values()) {
                if (!newPerms.has(previous.id)) {
                    changes.push(`**Permiso eliminado para:** ${previous.id}`);
                }
            }
        }

        if (!changes.length) return;

        const entry = await findExecutor(
            newChannel.guild,
            AuditLogEvent.ChannelUpdate,
            newChannel.id
        );

        await sendLog(
            newChannel.guild,
            'Canal modificado',
            `**Canal:** ${newChannel.name}\n**ID:** ${newChannel.id}\n${changes.join('\n')}`,
            COLORS.channel,
            [actorField(entry)]
        );
    });

    // 5. ROLES CREADOS
    client.on(Events.GuildRoleCreate, async role => {
        const entry = await findExecutor(
            role.guild,
            AuditLogEvent.RoleCreate,
            role.id
        );

        await sendLog(
            role.guild,
            'Rol creado',
            `**Nombre:** ${role.name}\n**ID:** ${role.id}\n**Color:** ${role.hexColor}`,
            COLORS.role,
            [actorField(entry)]
        );
    });

    // ROLES ELIMINADOS
    client.on(Events.GuildRoleDelete, async role => {
        const entry = await findExecutor(
            role.guild,
            AuditLogEvent.RoleDelete,
            role.id
        );

        await sendLog(
            role.guild,
            'Rol eliminado',
            `**Nombre:** ${role.name}\n**ID:** ${role.id}`,
            COLORS.moderation,
            [actorField(entry)]
        );
    });

    // ROLES EDITADOS
    client.on(Events.GuildRoleUpdate, async (oldRole, newRole) => {
        const changes = [];

        if (oldRole.name !== newRole.name) {
            changes.push(`**Nombre:** ${oldRole.name} → ${newRole.name}`);
        }

        if (oldRole.hexColor !== newRole.hexColor) {
            changes.push(`**Color:** ${oldRole.hexColor} → ${newRole.hexColor}`);
        }

        if (oldRole.permissions.bitfield !== newRole.permissions.bitfield) {
            changes.push('**Permisos modificados.**');
        }

        if (oldRole.hoist !== newRole.hoist) {
            changes.push('**Mostrar separado:** modificado.');
        }

        if (oldRole.mentionable !== newRole.mentionable) {
            changes.push('**Mencionable:** modificado.');
        }

        if (!changes.length) return;

        const entry = await findExecutor(
            newRole.guild,
            AuditLogEvent.RoleUpdate,
            newRole.id
        );

        await sendLog(
            newRole.guild,
            'Rol modificado',
            `**Rol:** ${newRole.name}\n**ID:** ${newRole.id}\n${changes.join('\n')}`,
            COLORS.role,
            [actorField(entry)]
        );
    });

    // 6. BANEOS
    client.on(Events.GuildBanAdd, async ban => {
        const entry = await findExecutor(
            ban.guild,
            AuditLogEvent.MemberBanAdd,
            ban.user.id
        );

        await sendLog(
            ban.guild,
            'Usuario baneado',
            `**Usuario:** ${ban.user.tag}\n**ID:** ${ban.user.id}\n**Razón:** ${entry?.reason || 'No especificada'}`,
            COLORS.moderation,
            [actorField(entry)],
            ban.user.displayAvatarURL({ size: 256 })
        );
    });

    // DESBANEOS
    client.on(Events.GuildBanRemove, async ban => {
        const entry = await findExecutor(
            ban.guild,
            AuditLogEvent.MemberBanRemove,
            ban.user.id
        );

        await sendLog(
            ban.guild,
            'Baneo retirado',
            `**Usuario:** ${ban.user.tag}\n**ID:** ${ban.user.id}`,
            COLORS.member,
            [actorField(entry)]
        );
    });

    // 7. CAMBIOS DEL SERVIDOR
    client.on(Events.GuildUpdate, async (oldGuild, newGuild) => {
        const changes = [];

        if (oldGuild.name !== newGuild.name) {
            changes.push(`**Nombre:** ${oldGuild.name} → ${newGuild.name}`);
        }

        if (oldGuild.icon !== newGuild.icon) {
            changes.push('**Icono modificado.**');
        }

        if (oldGuild.description !== newGuild.description) {
            changes.push('**Descripción modificada.**');
        }

        if (!changes.length) return;

        const entry = await findExecutor(
            newGuild,
            AuditLogEvent.GuildUpdate,
            newGuild.id
        );

        await sendLog(
            newGuild,
            'Servidor modificado',
            changes.join('\n'),
            COLORS.server,
            [actorField(entry)]
        );
    });

    // 8. ACTIVIDAD EN VOZ
    client.on(Events.VoiceStateUpdate, async (oldState, newState) => {
        const member = newState.member || oldState.member;
        if (!member) return;

        if (!oldState.channelId && newState.channelId) {
            await sendLog(
                newState.guild,
                'Usuario entró a voz',
                `**Usuario:** ${member.user.tag}\n**Canal:** ${newState.channel}`,
                COLORS.voice
            );
        } else if (oldState.channelId && !newState.channelId) {
            await sendLog(
                oldState.guild,
                'Usuario salió de voz',
                `**Usuario:** ${member.user.tag}\n**Canal anterior:** ${oldState.channel}`,
                COLORS.voice
            );
        } else if (oldState.channelId !== newState.channelId) {
            await sendLog(
                newState.guild,
                'Usuario cambió de canal de voz',
                `**Usuario:** ${member.user.tag}\n**Anterior:** ${oldState.channel}\n**Nuevo:** ${newState.channel}`,
                COLORS.voice
            );
        }
    });

    // 9. INVITACIONES CREADAS
    client.on(Events.InviteCreate, async invite => {
        if (!invite.guild) return;

        const entry = await findExecutor(
            invite.guild,
            AuditLogEvent.InviteCreate
        );

        await sendLog(
            invite.guild,
            'Invitación creada',
            `**Código:** ${invite.code}\n**Enlace:** https://discord.gg/${invite.code}\n**Canal:** ${invite.channel || 'Desconocido'}\n**Creador:** ${invite.inviter?.tag || 'Desconocido'}\n**Usos máximos:** ${invite.maxUses || 'Ilimitados'}`,
            COLORS.server,
            [actorField(entry)]
        );
    });

    // INVITACIONES ELIMINADAS
    client.on(Events.InviteDelete, async invite => {
        if (!invite.guild) return;

        const entry = await findExecutor(
            invite.guild,
            AuditLogEvent.InviteDelete
        );

        await sendLog(
            invite.guild,
            'Invitación eliminada',
            `**Código:** ${invite.code}\n**Canal:** ${invite.channel || 'Desconocido'}`,
            COLORS.moderation,
            [actorField(entry)]
        );
    });

    console.log('[IRONSHIELD] Sistema de auditoría conectado.');
}

module.exports = { registerAuditLogs };

