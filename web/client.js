export function subscribe(onState, onConnection = () => {}) {
  const events = new EventSource('/api/events');
  events.onmessage = (event) => {
    onConnection(true);
    onState(JSON.parse(event.data));
  };
  events.onerror = () => onConnection(false);
  return events;
}

export function formatNumber(number) {
  return '#' + String(number).padStart(3, '0');
}
