import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary caught:', error, info)
  }

  handleReload = () => {
    this.setState({ hasError: false })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F6F8] dark:bg-[#111827] flex items-center justify-center p-6">
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-10 text-center max-w-sm">
            <p className="text-4xl mb-3">⚠️</p>
            <h3 className="text-base font-semibold mb-2 dark:text-white">Something went wrong</h3>
            <p className="text-sm text-gray-400 mb-5">An unexpected error occurred while loading this page.</p>
            <button
              onClick={this.handleReload}
              className="bg-primary-900 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors"
            >
              Try Again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}