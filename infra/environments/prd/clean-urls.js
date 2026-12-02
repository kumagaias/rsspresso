function handler(event) {
  var request = event.request;
  if (request.uri === '/chat' || request.uri === '/chat/') request.uri = '/chat.html';
  if (request.uri === '/bot' || request.uri === '/bot/') request.uri = '/bot.html';
  return request;
}
