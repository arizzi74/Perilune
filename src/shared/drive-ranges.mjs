export const driveMultiples=Object.freeze([0,0,.01,1,10,100,1000,10000,1000000])
export const driveMarks=Object.freeze(['','25 km/s','0.01 c','1 c','10 c','100 c','1,000 c','10,000 c','1,000,000 c'])
export const validDriveLevel=value=>Number.isInteger(value)&&value>=0&&value<driveMultiples.length
