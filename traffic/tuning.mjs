// The numbers that shape the traffic: how each kind of mover behaves, and how many there are. All in metres and seconds.
import {CAR,AXLES} from './roads.mjs'
import {PERSON,RIDER} from './paths.mjs'

// Everything about driving. gaps are ticks before and after that the place must be free. boards is for
// passengers, see found() in timetable.mjs. All kinds have the same fields, which keeps the planner fast.
export const DRIVER={half:CAR[0],wide:CAR[1],axles:AXLES,sideways:2.4,brake:1.9,pull:1.8,nose:2.7,gaps:[0,-3,3,-6,6,-11,11],follow:6,long:.6,side:.1,slots:8,patience:62,budget:90,eases:6,soft:false,boards:0}
// Backing out of a drive.
export const REVERSE={...DRIVER,eases:0,pull:.9,brake:1,sideways:1}
// A bus of 12 m on wheels 6 m apart. It pulls away gently, so that people can stand in it. turn is the tightest bend it can drive,
// hold how many seconds it stands at a stop.
export const BUS={...DRIVER,half:6,wide:1.28,axles:3,sideways:1.1,brake:1.2,pull:1.1,nose:6.7,side:.12,turn:8,hold:[12,20]}
// Which of the mapped lines run.
export const BUS_LINES=['310','370','378','X970','374']
// Whoever is soft waits at the kerb until the street is free.
export const WALKER={half:PERSON[0],wide:PERSON[1],axles:.3,sideways:.9,brake:1.2,pull:1.2,nose:.35,gaps:[0,-4,4,-8,8],follow:8,long:.3,side:.24,patience:40,soft:true,boards:0}
export const CYCLIST={...WALKER,half:RIDER[0],wide:RIDER[1],axles:.53,sideways:1.7,brake:1.6,pull:.9,nose:1.1}

// Customers squeeze past parked cars. How many come to each car park within one timetable is invented.
export const SHOPPER={...WALKER,half:.2,wide:.2,long:.1,side:.07}
// Passengers walk among each other like customers, but keep as clear of cars as everyone else on a path does, also while they wait at the stop.
export const PASSENGER={...SHOPPER,long:.24,side:.19}
export const CUSTOMERS={stern:34,heininger:18}

// Cars per timetable in each lane. The B11 carries about 37,000 a day, the rest is invented.
export const wanted=l=>l.lot?0:l.hand?l.share??0:l.rank>=6?112:l.rank>=5?40:l.rank>=4?16:l.rank>=2.5?8:l.rank>=2?3:1
// Side streets from the busiest to the quietest: the ranks from and below.
export const SIDE_STREETS=[[4.5,6],[3.5,4.5],[2.4,3.5],[0,2.4]]
// Drives of residents per tile, and at least for a street with a dead end, which nobody else can use.
export const RESIDENTS={tile:7,deadEnd:2}
// Riders and walkers on each path, and how fast they are. Cycle paths are busier than the rest.
export const PATH_USERS=[
  {on:'cycle paths',rides:true,goal:10,speed:4.4},
  {on:'shared paths',rides:true,goal:2,speed:4},
  {on:'cycle paths',rides:false,goal:4,speed:1.3},
  {on:'paths',rides:false,goal:3,speed:1.25},
  {on:'pavements',rides:false,goal:2,speed:1.3}
]

// Traffic on the main roads, see stream.mjs: the room between two who stand, the seconds in which a driver reacts, and the hardest braking.
// Whoever has to brake more than abrupt gets left out, see mainroads.mjs. // A bus gets slack times as long as on an empty road from stop to stop, quick times where it drives fast, and spare seconds more. full: how much of a roundabout may be taken up.
export const CROWD={gap:2.2,react:1.1,hard:5,abrupt:3,slack:1.25,quick:1.1,spare:8,full:.65}
// The traffic there. goal: cars per lane and timetable, most: never more. patience: the slowest drivers are this much slower than the others.
// apart: seconds between two in a group. longest: metres of a whole trip. Every settle rounds without a repeating state, leave cars are left out.
export const MAIN_ROADS={goal:135,most:141,patience:.07,apart:2.8,longest:12000,rounds:60,settle:10,leave:8}
// How many turn left off a main road at one place, where there is no lane for them.
export const LEFT_TURNS=5
