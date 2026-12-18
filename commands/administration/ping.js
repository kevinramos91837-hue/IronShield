
module.exports = {
    name: 'ping',
    description: 'Comprueba la latencia del bot.',

    async execute(message, args, client) {

        const latency = client.ws.ping;

        await message.reply(
            `Pong! Latencia: ${latency}ms`
        );
    }
};



