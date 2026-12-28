// With this seed cars come one after the other when the bus wants to leave, so it needs one that lets it out. Without that it waits for a minute.
export default {
  about:'A bus stands in a bay. The cars pass at their own pace, then one of them lets it out.',
  tiles:[[0,0],[1,0]],
  street:{from:-232,to:672,cars:140,stops:[{at:300,bay:3.4,hold:20}]},
  seed:60,
  expect:{passing:{least:20,speed:12},leaves:10,wrap:6},
  look:{at:[290,0],wide:150,high:14}
}
