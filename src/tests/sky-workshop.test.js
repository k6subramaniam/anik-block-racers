import test from 'node:test'
import assert from 'node:assert/strict'
import {WIDTH,LIMIT,MATERIALS,emptyPlot,readPlot,savePlot,moveCursor,editPlot} from '../build/plot.js'

test('island stacks keep insertion order, reject invalid moves, and preserve undo snapshots',()=>{
  const start=emptyPlot()
  let plot=start
  for(let i=0;i<LIMIT;i++)plot=editPlot(plot,4,i)
  assert.equal(plot[4],'01234')
  assert.equal(start[4],'')
  for(const [i,t] of [[4,0],[0,-1],[-1,0],[WIDTH*WIDTH,0],[0,MATERIALS.length],[1,.5]]){
    assert.equal(editPlot(plot,i,t),plot)
  }
  assert.equal(editPlot(plot,4,-1)[4],'0123')
  assert.equal(plot[4],'01234')
})

test('sky saves round-trip, with damaged or disabled storage falling back to an empty plot',()=>{
  let json
  const storage={getItem:()=>json,setItem:(_,value)=>{json=value}}
  const plot=editPlot(emptyPlot(),3,5)
  assert.equal(savePlot(plot,storage),true)
  assert.deepEqual(readPlot(storage),plot)
  for(const bad of ['bad json','[]',json.replace('5','6'),json.replace('5','012345')]){
    assert.deepEqual(readPlot({getItem:()=>bad}),emptyPlot())
  }
  assert.equal(savePlot(plot,{}),false)
  assert.deepEqual(readPlot({}),emptyPlot())
})

test('keyboard building stays on the island and directions follow the camera',()=>{
  assert.equal(moveCursor(0,'ArrowUp',0),0)
  assert.equal(moveCursor(WIDTH-1,'ArrowRight',0),WIDTH-1)
  const middle=Math.floor(WIDTH*WIDTH/2)
  for(const [turn,delta] of [1,-WIDTH,-1,WIDTH].entries()){
    assert.equal(moveCursor(middle,'ArrowRight',turn),middle+delta)
  }
})
