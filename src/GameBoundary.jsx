import React from 'react'
export class GameBoundary extends React.Component {
  state={error:null}
  static getDerivedStateFromError(error){return {error}}
  componentDidMount(){
    this.lost=()=>this.setState({error:new Error('WebGL context lost')})
    // Renderer setup runs asynchronously outside React's error boundary.
    this.rendererError=e=>{
      if(!/creating (?:a )?webgl context|webglrenderer.*webgl/i.test(e.reason?.message||''))return
      e.preventDefault()
      this.lost()
    }
    window.addEventListener('unhandledrejection',this.rendererError)
    document.addEventListener('webglcontextcreationerror',this.lost,true)
    document.addEventListener('webglcontextlost',this.lost,true)
  }
  componentWillUnmount(){
    window.removeEventListener('unhandledrejection',this.rendererError)
    document.removeEventListener('webglcontextcreationerror',this.lost,true)
    document.removeEventListener('webglcontextlost',this.lost,true)
  }
  render(){
    if(!this.state.error)return this.props.children
    const graphics=/webgl|context|gpu/i.test(this.state.error.message)
    return <div className="ar-failure" role="alert"><section>
      <h2>{graphics?'3D graphics unavailable':'Game files unavailable'}</h2>
      <p>{graphics?'This game needs WebGL 2. Close other 3D tabs, enable graphics acceleration or try another browser.':'Reconnect and try again to load the game files. Your saved scores are still on this device.'}</p>
      <button onClick={()=>location.reload()}>Retry</button><button onClick={this.props.onHome}>Home</button>
    </section></div>
  }
}
