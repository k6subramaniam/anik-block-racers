import React from 'react'

// Tiny original sprites, drawn in integer units so every colour is one path.
const pictures={
  grandprix:[
    '  XX           ',
    ' XooXXXXXXXXX  ',
    ' XooXwwwXXwwXX ',
    '  XsXwwwXXwwwX ',
    '  XsXssswwXXXx ',
    '  XsXXXXwwXXXx ',
    '  XsXwwwXXwwwX ',
    '  XsXwwwXXwwXX ',
    '  XsXXXXXXXXX  ',
    '  XsX          ',
    ' XgggGXXX      ',
    'XgGGgggggXXXX  ',
    'XGGgGggGGgggGX ',
    'XbBGbbGbbGGbbX ',
    ' XXXbbBbBbbXXX ',
    '    XXXXXXX    '],
  battle:[
    '        XrX     ',
    '    X   XrXX X  ',
    '   XrX XrorX X  ',
    '    X XroorX    ',
    '     XroyyorX X ',
    '   XXXoywyorX   ',
    '  XzzXroyoorXX  ',
    '  XzzXXorrrXzzX ',
    ' XXszzXorXzszXX ',
    ' XszXXXroXzzzX  ',
    'XszXrroXXzzszXX ',
    'XzzzrXzzzszzzzX ',
    'XzXroXzzXzszsXX ',
    'XXroooXXzzXXX   ',
    '  XXXXXXxx      '],
  smash:[
    '      XXX      ',
    '      XyyX     ',
    '      XoXX     ',
    '       s       ',
    '  XXXXXXXXXXX  ',
    ' XwcccccccccaX ',
    ' XccaaaaaaaacX ',
    'XXaXXXXXXXXXaXX',
    'XaXXgtXXXgtXXaX',
    'XaXXtgXXXtgXXaX',
    'XXaXXXXXXXXXaXX',
    ' XacccaaacccaX ',
    ' XaaaXwwwXaaaX ',
    '  XXXXXXXXXXX  ',
    '    XX   XX    '],
  explore:[
    '      XXXXX     ',
    '    XXgwwggXX   ',
    '   XgggggGGgGX  ',
    '   XgGggGggGGX  ',
    ' XXXggGGgGGGDX  ',
    'XgggggggGGggGXX ',
    'XgGggGggGGGGDGX ',
    'XGGGGGgGGDDGGDX ',
    ' XXDDDXXXDDDXX  ',
    '   XXXbBXxXX    ',
    '  p  XbBX   yX  ',
    '  GXXxbBXXXXGX  ',
    ' XggggGgggGGgGX ',
    ' XbBBGbbGbbbBBX ',
    '  XXXXXXXXXXXX  '],
  cup:[
    '  XXXXXXXXXXX  ',
    '  XwyyyyyyyoX  ',
    'XXXwyoooooyoXXX',
    'XyXwyyyyyyyoXyX',
    'XoXyywywyoyoXoX',
    'XoXoyywyoyyoXoX',
    ' XoXoyyyyyoXoX ',
    '  XXooyyyooXX  ',
    '    XooyooX    ',
    '     XoyoX     ',
    '      XoX      ',
    '    XXyyoXX    ',
    '   XbbbbbbbX   ',
    '  XBBByyyBBBX  ',
    '  XXXXXXXXXXX  '],
  invite:[
    '        XXXX    ',
    '       XcwwcX   ',
    '  XXXX XcXXaXX  ',
    ' XwgggXXcXwwXX  ',
    ' XggGGXaaXXXaX  ',
    ' XGXXXXXXXaaXX  ',
    ' XGXwwwX XXaXX  ',
    ' XGGXXXGX caaaX ',
    '  XGGGGX   XXX  ',
    ' XXDDGGXX XXyXX ',
    'XgGGGGgGGXXyyyX ',
    'XGgGGGGGGXyyyyyX',
    'XDDDGDDDDXXyyyX ',
    ' XXXXXXXX XXyXX ',
    '           XXX  ']
}
const palette={X:'#091521',x:'#132f37',w:'#fffbe2',s:'#abbcc7',o:'#f18b21',r:'#ff4628',y:'#ffd952',g:'#aeef43',G:'#55ac3b',D:'#25644a',b:'#b37345',B:'#70412d',z:'#5a4f6b',p:'#ff8dd3',a:'#2d93c5',c:'#82edff',t:'#64ffe9'}
const paths=Object.fromEntries(Object.entries(pictures).map(([name,rows])=>{
  const cells={}
  rows.forEach((row,y)=>[...row].forEach((ch,x)=>{
    if(ch!==' ')cells[ch]=(cells[ch]||'')+'M'+x+' '+y+'h1v1h-1Z'
  }))
  return [name,Object.entries(cells)]
}))
export function PixelIcon({name}){
  return <svg aria-hidden="true" className="px-icon" viewBox="0 0 16 16" shapeRendering="crispEdges">
    {paths[name].map(([key,d])=><path key={key} fill={palette[key]} d={d}/>)}
  </svg>
}
