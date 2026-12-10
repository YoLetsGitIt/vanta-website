// Sample data for the studio page's email section, shared by the phone screen and the desktop tiles. The emails
// are Vanta Studio's own examples (Marketing > Create and send), word for word; clients and counts are made up.
export const studioName = 'Northside Tattoo';
export const campaigns = [
  { name: 'Flash day', subject: () => `Flash day at ${studioName}`, body: 'We’re running a flash day soon, with a fresh sheet of designs at set prices. First in, best dressed.' },
  { name: 'Books open', subject: () => 'Our books are open', body: 'Our books are open for new bookings. Spots tend to go quickly, so reply to this email with your idea and we’ll get back to you with times.' },
  { name: 'Last-minute opening', subject: () => 'A spot just opened up', body: 'We’ve had a cancellation and a spot has opened up this week. If you’d like it, reply to this email and it’s yours.' },
  { name: 'We miss you', subject: name => `It’s been a while, ${name}`, body: 'It’s been a while since your last visit and we’d love to see you again. If you’ve been thinking about your next tattoo or piercing, reply to this email and we’ll find a time.' },
];
export const groups = [['Everyone', 248], ['Not booked', 131], ['Lapsed', 64]];
export const firstNames = ['Mia', 'Jamie', 'Avery', 'Casey', 'Noah'];
export const recipients = ['Mia Carter', 'Jamie Wilson', 'Avery Brooks', 'Casey Lane'];
