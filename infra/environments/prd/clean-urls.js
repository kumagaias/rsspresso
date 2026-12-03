function handler(event) {
  var request = event.request;
  if (request.uri === '/chat' || request.uri === '/chat/' || request.uri === '/chat.html') {
    return { statusCode: 302, statusDescription: 'Found', headers: { location: { value: '/#hero' }, 'cache-control': { value: 'no-cache' } } };
  }
  if (request.uri === '/bot' || request.uri === '/bot/') request.uri = '/bot.html';
  if (request.uri === '/account' || request.uri === '/account/') request.uri = '/account.html';
  return request;
}
