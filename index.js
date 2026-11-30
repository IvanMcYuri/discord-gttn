import { Client, GatewayIntentBits } from "discord.js";

const BOT_TOKEN = process.env.BOT_TOKEN;
const MAKE_WEBHOOK_URL = process.env.MAKE_WEBHOOK_URL;

const WATCHED_CHANNELS = {
  "1446455390622453821": "memes",
  "1446471410418581627": "beauty",
  "1477392714529116492": "aesthetics",
  "1487173285451006014": "art",
  "1446519819292643441": "culinary"
};

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

client.once("ready", () => {
  console.log(`Бот запущен и слушает каналы как ${client.user.tag}`);
});

client.on("messageCreate", async (message) => {
  // 1. Отсеиваем ботов, вебхуки и системные сообщения
  if (message.author?.bot || message.webhookId || message.system) return;

  // 2. Проверяем, входит ли канал в список 5 каналов
  const categoryName = WATCHED_CHANNELS[message.channelId];
  if (!categoryName) return;

  // 3. Отправляем предупреждение автору с автоудалением через 5 секунд (5000 мс)
  try {
    const notice = await message.reply({
      content: `⏳ <@${message.author.id}>, your submission has been accepted and is currently being reviewed by the moderators!\n// <@${message.author.id}>, ваша заявка на публикацію принята и находится на разсмотрѣніи модераторами!`
    });

    setTimeout(() => {
      notice.delete().catch(() => {});
    }, 5000);
  } catch (err) {
    console.error("Не удалось отправить уведомление:", err.message);
  }

  // 4. Передаем данные заявки в Make
  const payload = {
    category: categoryName,
    channel_id: message.channelId,
    message_id: message.id,
    content: message.content,
    author_id: message.author.id,
    author_username: message.author.username,
    attachments: message.attachments.map(a => a.url),
    created_at: message.createdAt.toISOString()
  };

  await fetch(MAKE_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
});

client.login(BOT_TOKEN);
