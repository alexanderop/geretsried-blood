// The corner lies between walls. The bus calls at a stop before it, so that it comes the whole way. This tile is far away from the centre,
// where the engine would draw what is built by hand.
const S=4400
export default {
  about:'A bus of 12 m takes a narrow corner between walls, while cars come both ways.',
  tiles:[[0,10]],
  roads:[{highway:'residential',speed:30,wide:6.5,points:[[-240,S],[60,S],[60,S+240]]}],
  stops:[[-60,S+5]],
  walls:[[[-200,S-4],[64,S-4],[64,S+200]],[[20,S+4],[56,S+4],[56,S+40]]],
  cars:20,
  expect:{turned:{angle:85,kerb:0},leaves:8},
  look:{at:[45,S+12],wide:60,high:44,turn:true}
}
