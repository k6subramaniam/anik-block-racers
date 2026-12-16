import React from 'react'
import Career from '../progress/Career.jsx'

// Keep the Battle launcher focused on performance upgrades. The same driver's
// choices can also be edited in the Garage tab from Home.
export default function Garage(props){
  return <Career {...props} initialTab="tune"/>
}
