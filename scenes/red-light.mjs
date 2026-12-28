export default {
  about:'A light changes every minute. Nobody passes it on red, and the queue leaves on green. A bus that comes from its stop waits in it as well.',
  tiles:[[0,0],[1,0]],
  street:{from:-232,to:672,cars:120,stops:[{at:100,bay:3.4,hold:20}],light:{at:350,group:0}},
  expect:{released:{least:3,within:3},leaves:12},
  look:{at:[310,0],wide:150,high:14,light:true}
}
