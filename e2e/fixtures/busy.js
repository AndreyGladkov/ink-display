const channel = new MessageChannel();
channel.port1.onmessage = () => {
  const end = performance.now() + 10;
  while (performance.now() < end);
  channel.port2.postMessage(0);
};
channel.port2.postMessage(0);
